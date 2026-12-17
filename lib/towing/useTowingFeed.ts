import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import { useNewRequestAlert } from '@/lib/notifications/useNewRequestAlert';
import { COVERAGE_MAX_MILES, getCoverageRadius } from '@/lib/towing/coverageRadius';
import { withMyQuotes } from '@/lib/towing/myQuote';

/** The reach the server uses for tow pushes (MA-719); with no radius chosen the feed is asked for the same. */
export const RADIUS_MILES = COVERAGE_MAX_MILES;

/** How often the list is asked for again while its screen is open. */
export const FEED_POLL_MS = 15000;

/** Live messages after which the list may have changed. */
const REFRESH_ON = ['new_request', 'assistance_update', 'socket_connect', 'app_resumed'];

/**
 * Open towing requests for the provider (`GET /assistance?status=pending&assistanceType=towing`). Read again when the screen comes to
 * front and when the server announces a new request or a change; the position narrows it by distance when the phone can give one.
 */
export function useTowingFeed(enabled: boolean): {
    items: AssistanceRequest[];
    loading: boolean;
    failed: boolean;
    reload: (options?: { silent?: boolean }) => Promise<void>;
} {
    const { lastMessage } = useSocket();
    const { user } = useUser();
    const scope = user?.id;
    const [items, setItems] = useState<AssistanceRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const handled = useRef<unknown>(null);
    // Each read gets a number: a slow refinement of an older read must not overwrite a newer one.
    const latest = useRef(0);

    // The list goes up as it came (nothing waits for the quotes), keeping the quotes already known so a reload does not make them blink;
    // then each request is marked with this provider's own quote, which the feed does not carry.
    const publish = useCallback(async (list: AssistanceRequest[], mine: number) => {
        setItems((prev) => list.map((r) => ({ ...r, myQuote: r.myQuote ?? prev.find((p) => p.id === r.id)?.myQuote })));
        if (!scope) return;
        const marked = await withMyQuotes(list, scope, (id) => assistanceDAO.getOffers(id)).catch(() => null);
        if (marked && mine === latest.current) setItems(marked);
    }, [scope]);

    const reload = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent === true;
        const mine = ++latest.current;
        if (!silent) setLoading(true);
        try {
            const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
            const granted = Boolean(permission?.granted);
            // The list is asked for at once. The last known position answers instantly, so it narrows the first read when there is one;
            // waiting here for a fresh GPS fix (up to its timeout, indoors or on a device that just woke) is what made the screen slow.
            const last = granted ? await Location.getLastKnownPositionAsync().catch(() => null) : null;
            // The radius the provider chose for their area (the maximum when none); it narrows the list by distance from where they are.
            const radiusMiles = await getCoverageRadius(scope);
            const reach = (fix: { coords: { latitude: number; longitude: number } } | null) => (fix ? { lat: fix.coords.latitude, lng: fix.coords.longitude, radiusMiles } : undefined);
            const first = await assistanceDAO.getTowingFeed(reach(last));
            if (mine !== latest.current) return;
            void publish(first, mine);
            setFailed(false);
            setLoading(false);
            // No position yet: a fresh fix is waited for in the background and, if it comes, narrows the list by distance.
            if (granted && !last) {
                const fix = await getCurrentPositionOrNull();
                if (fix && mine === latest.current) {
                    const narrowed = await assistanceDAO.getTowingFeed(reach(fix)).catch(() => null);
                    if (narrowed && mine === latest.current) void publish(narrowed, mine);
                }
            }
        } catch {
            if (mine === latest.current && !silent) setFailed(true);
        } finally {
            if (mine === latest.current) setLoading(false);
        }
    }, [scope, publish]);

    useFocusEffect(useCallback(() => {
        if (enabled) void reload();
    }, [enabled, reload]));

    // The server does not announce a new request to a tow or locksmith provider (its live connection is only for technicians), so while the
    // screen is open the list is asked for again every so often, quietly: no loader, no error banner if one read fails.
    useFocusEffect(useCallback(() => {
        if (!enabled) return undefined;
        const id = setInterval(() => { void reload({ silent: true }); }, FEED_POLL_MS);
        return () => clearInterval(id);
    }, [enabled, reload]));

    useEffect(() => {
        if (lastMessage === handled.current) return;
        handled.current = lastMessage;
        if (enabled && lastMessage && REFRESH_ON.includes(lastMessage.type)) void reload();
    }, [lastMessage, enabled, reload]);

    // A request that appears while the app is open is announced with the on-screen alert, sound and vibration.
    useNewRequestAlert(items, loading, enabled, 'towing');

    return { items, loading, failed, reload };
}
