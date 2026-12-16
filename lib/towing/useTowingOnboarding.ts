import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useUser } from '@/context/UserContext';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { type OnboardingSnapshot, type OnboardingSummary, summarize } from './onboardingEngine';

/**
 * Where the tow provider stands, read from the server every time the screen comes to front (coming back from identity, terms or the
 * payout page changes it). Nothing is remembered on the phone: the summary is recomputed from the snapshot.
 */
export function useTowingOnboarding(): {
    snapshot: OnboardingSnapshot | null;
    summary: OnboardingSummary;
    loading: boolean;
    /** Reads that failed on the last load: what they cover is not shown as "nothing done". */
    failed: string[];
    reload: () => Promise<void>;
} {
    const { user } = useUser();
    const userId = user?.id ?? null;
    const [snapshot, setSnapshot] = useState<OnboardingSnapshot | null>(null);
    const [failed, setFailed] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    const reload = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        try {
            const result = await towingProviderDAO.loadSnapshot(userId);
            setSnapshot(result.snapshot);
            setFailed(result.failed);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useFocusEffect(useCallback(() => { void reload(); }, [reload]));

    return { snapshot, summary: summarize(snapshot), loading, failed, reload };
}
