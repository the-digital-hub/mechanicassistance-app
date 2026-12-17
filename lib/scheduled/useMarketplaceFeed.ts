import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { apiErrorCode } from '@/lib/payments/cardRequired';
import { marketplaceCache } from '@/lib/mechanic-feed';
import { loadDeclined } from './declined';
import { feedProblem, parseRequestNotes, toFeedRequest, type FeedProblem } from './provider';
import { hasSentQuote } from './quotes';

/** The owner will take the vehicle to a repair shop (instead of the technician coming to it). */
export const forShops = (r: Pick<AssistanceRequest, 'notes' | 'date'>) => parseRequestNotes(r.notes, r.date).mode === 'workshop';

/** How often the feed is asked again while its screen is open. */
export const POLL_MS = 30000;

/** Socket messages after which the feed may have changed. */
const REFRESH_ON = ['new_request', 'assistance_update', 'appointment_update', 'socket_connect', 'app_resumed'];

export interface MarketplaceFeed {
    /** Scheduled requests the provider can quote, shaped like the rest of the feed. */
    items: AssistanceRequest[];
    /** Why the provider cannot see any, when the backend said so. An empty list is not a problem. */
    problem: FeedProblem | null;
    loading: boolean;
    reload: () => void;
}

/**
 * Provider side of scheduled requests: they no longer come in `GET /assistance?status=pending`, only
 * in `GET /marketplace/requests`. Reloads on focus and on the socket events that can change the list.
 */
export function useMarketplaceFeed(enabled: boolean, lastMessage: { type: string } | null | undefined, userId?: string | null): MarketplaceFeed {
    // Another screen already loaded it (same user): start from that, so the first paint is the cards and not a placeholder.
    const cached = !!userId && marketplaceCache.userId === userId;
    const [items, setItems] = useState<AssistanceRequest[]>(cached ? marketplaceCache.items : []);
    const [problem, setProblem] = useState<FeedProblem | null>(null);
    const [loading, setLoading] = useState(enabled && !cached);
    const loaded = useRef(cached);

    const load = useCallback(async () => {
        if (!enabled) {
            setLoading(false);
            return;
        }
        if (!loaded.current) setLoading(true);
        try {
            const [list, declined] = await Promise.all([assistanceDAO.getMarketplaceRequests(), loadDeclined()]);
            // A request the technician already quoted stays listed even if it was skipped before.
            // A technician goes to the vehicle: a request where the owner takes the car to a repair shop is for shops, not for them
            // (one this technician already quoted stays listed).
            const next = list.filter((r) => r.myOffer || !declined.includes(r.id)).map(toFeedRequest).filter((r) => hasSentQuote(r) || !forShops(r));
            setItems(next);
            if (userId) { marketplaceCache.userId = userId; marketplaceCache.items = next; }
            setProblem(null);
            loaded.current = true;
        } catch (error) {
            setItems([]);
            setProblem(feedProblem(apiErrorCode(error)));
        } finally {
            setLoading(false);
        }
    }, [enabled, userId]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    // The server announces nothing when a scheduled request is created (no `new_request`, no push), so a request would wait for the
    // next focus or resume. While this screen is open, ask again every so often.
    useFocusEffect(
        useCallback(() => {
            if (!enabled) return undefined;
            const id = setInterval(() => { void load(); }, POLL_MS);
            return () => clearInterval(id);
        }, [enabled, load]),
    );

    useEffect(() => {
        if (lastMessage && REFRESH_ON.includes(lastMessage.type)) load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lastMessage]);

    return { items, problem, loading, reload: load };
}
