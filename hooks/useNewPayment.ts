import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { hasNewPayment } from '@/lib/payments/newPayments';

/**
 * True while the technician has a payment they have not seen in the Wallet. Asked again whenever the screen is shown and when the app comes
 * back to the foreground. Does nothing (and answers false) when `enabled` is false.
 */
export function useNewPayment(userId: string | undefined, enabled: boolean): boolean {
    const [isNew, setIsNew] = useState(false);

    const check = useCallback(() => {
        if (!enabled || !userId) {
            setIsNew(false);
            return;
        }
        hasNewPayment(userId).then(setIsNew).catch(() => undefined);
    }, [enabled, userId]);

    useFocusEffect(check);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
        return () => sub.remove();
    }, [check]);

    return enabled && isNew;
}
