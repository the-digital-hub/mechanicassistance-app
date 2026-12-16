import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { AssistanceRequest, LocksmithDetails } from '@/lib/dao/interfaces';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import { locksmithDetailsOf } from '@/lib/locksmith/request';
import { getCoverageRadius } from '@/lib/towing/coverageRadius';
import { withMyQuotes } from '@/lib/towing/myQuote';

/** How many requests are asked about one by one for their situation in a read: the list does not carry it, the request does. */
const MAX_DETAIL_READS = 20;

/**
 * Open locksmith requests for the provider (`GET /assistance?status=pending&assistanceType=locksmith`), the way the tow feed is read: again
 * when the screen comes to front and when the server announces a new request or a change, narrowed by distance when the phone can give a
 * position. The reach is the one the provider chose for their area (the same setting as the tow provider's).
 *
 * The list rows do not carry what happened (`locksmithDetails`: the situation and whether someone may be trapped), but each request does. The
 * list goes up as it came and the details are read in the background, once per request, so the cards fill in without the screen waiting.
 *
 * A locksmith request is quoted with offers and stays `pending` for everyone until the owner picks one, so the list cannot say "you already
 * quoted this": the offers of each request are read too (as the tow feed does) and each request is marked with this provider's own quote.
 */
export function useLocksmithFeed(enabled: boolean): {
    items: AssistanceRequest[];
    loading: boolean;
    failed: boolean;
    reload: () => Promise<void>;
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
    // What was learned about each request, kept so a reload does not ask again nor make the cards blink.
    const known = useRef(new Map<string, LocksmithDetails>());
    // The same for this provider's own quote on each request (null: read, and none sent).
    const quotes = useRef(new Map<string, AssistanceRequest['myQuote']>());

    const withKnown = useCallback((list: AssistanceRequest[]) => list.map((r) => {
        const learned = known.current.get(r.id);
        const withDetails = !locksmithDetailsOf(r) && learned ? { ...r, locksmithDetails: learned } : r;
        return quotes.current.has(r.id) ? { ...withDetails, myQuote: quotes.current.get(r.id) } : withDetails;
    }), []);

    const publish = useCallback(async (list: AssistanceRequest[], mine: number) => {
        setItems(withKnown(list));
        const missing = list.filter((r) => !locksmithDetailsOf(r) && !known.current.has(r.id)).slice(0, MAX_DETAIL_READS);
        await Promise.all([
            ...missing.map(async (r) => {
                try {
                    const details = locksmithDetailsOf(await assistanceDAO.getById(r.id));
                    if (details) known.current.set(r.id, details);
                } catch {
                    // A request that cannot be read simply shows without them.
                }
            }),
            (async () => {
                if (!scope) return;
                const marked = await withMyQuotes(list, scope, (id) => assistanceDAO.getOffers(id)).catch(() => list);
                marked.forEach((r) => { if (r.myQuote !== undefined) quotes.current.set(r.id, r.myQuote); });
            })(),
        ]);
        if (mine === latest.current) setItems(withKnown(list));
    }, [withKnown, scope]);

    const reload = useCallback(async () => {
        const mine = ++latest.current;
        setLoading(true);
        try {
            const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
            const granted = Boolean(permission?.granted);
            // The list is asked for at once, with the last known position when there is one; a fresh GPS fix is not waited for.
            const last = granted ? await Location.getLastKnownPositionAsync().catch(() => null) : null;
            const radiusMiles = await getCoverageRadius(scope);
            const reach = (fix: { coords: { latitude: number; longitude: number } } | null) => (fix ? { lat: fix.coords.latitude, lng: fix.coords.longitude, radiusMiles } : undefined);
            const first = await assistanceDAO.getLocksmithFeed(reach(last));
            if (mine !== latest.current) return;
            void publish(first, mine);
            setFailed(false);
            setLoading(false);
            if (granted && !last) {
                const fix = await getCurrentPositionOrNull();
                if (fix && mine === latest.current) {
                    const narrowed = await assistanceDAO.getLocksmithFeed(reach(fix)).catch(() => null);
                    if (narrowed && mine === latest.current) void publish(narrowed, mine);
                }
            }
        } catch {
            if (mine === latest.current) setFailed(true);
        } finally {
            if (mine === latest.current) setLoading(false);
        }
    }, [scope, publish]);

    useFocusEffect(useCallback(() => {
        if (enabled) void reload();
    }, [enabled, reload]));

    useEffect(() => {
        if (lastMessage === handled.current) return;
        handled.current = lastMessage;
        if (enabled && (lastMessage?.type === 'new_request' || lastMessage?.type === 'assistance_update')) void reload();
    }, [lastMessage, enabled, reload]);

    return { items, loading, failed, reload };
}
