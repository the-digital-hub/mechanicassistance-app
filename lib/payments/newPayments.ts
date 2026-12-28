import AsyncStorage from '@react-native-async-storage/async-storage';

import { earningsDAO } from '@/lib/dao/EarningsDAO';

const key = (userId: string) => `wallet.seenAt.${userId}`;

/** When the newest earning of the technician was created (ISO), or null when there is none or billing cannot be reached. */
async function newestEarning(): Promise<string | null> {
    try {
        const res = await earningsDAO.list({ sort: 'newest' });
        const times = res.items.map((e) => e.createdAt).filter(Boolean).sort();
        return times.length ? times[times.length - 1] : null;
    } catch {
        return null;
    }
}

/**
 * Is there a payment (an earning) newer than the last one the technician saw in the Wallet? The first time there is nothing to compare with:
 * what already exists counts as seen, so the badge never lights up for the past.
 */
export async function hasNewPayment(userId: string): Promise<boolean> {
    const newest = await newestEarning();
    if (!newest) return false;
    try {
        const seen = await AsyncStorage.getItem(key(userId));
        if (!seen) {
            await AsyncStorage.setItem(key(userId), newest);
            return false;
        }
        return Date.parse(newest) > Date.parse(seen);
    } catch {
        return false;
    }
}

/** The technician opened the Wallet: every payment up to the newest one is seen. */
export async function markPaymentsSeen(userId: string): Promise<void> {
    const newest = await newestEarning();
    if (!newest) return;
    try {
        await AsyncStorage.setItem(key(userId), newest);
    } catch {
        /* the badge may show once more */
    }
}
