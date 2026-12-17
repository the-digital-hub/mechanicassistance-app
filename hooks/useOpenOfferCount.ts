import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { openOffersByTotal } from '@/lib/scheduled/offers';

/**
 * How many offers a scheduled request of the owner has received and still open (0 until known, and for anything that is not waiting
 * for quotes). Looked up each time the screen comes back into focus, so a card that was open while a quote arrived catches up.
 */
export function useOpenOfferCount(requestId: string | undefined, enabled: boolean): number {
    const [count, setCount] = useState(0);
    useFocusEffect(
        useCallback(() => {
            if (!enabled || !requestId) {
                setCount(0);
                return undefined;
            }
            let cancelled = false;
            assistanceDAO
                .getOffers(requestId)
                .then((list) => { if (!cancelled) setCount(openOffersByTotal(list).length); })
                .catch(() => { /* the card simply keeps saying it waits for quotes */ });
            return () => { cancelled = true; };
        }, [requestId, enabled]),
    );
    return count;
}
