import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';

/** Param the profile's setup rows add: the provider is already inside and is only looking at or updating what is on file. */
export const MANAGE_PARAM = 'manage=1';

/**
 * True when a setup step's screen was opened from inside the tow mode (the profile) and not as a step of the first-time setup. The first-time
 * setup shows its horizontal timeline and "STEP n" pill; opening the same screen later to see or change the data shows neither.
 */
export function useManageMode(): boolean {
    const { manage } = useLocalSearchParams<{ manage?: string }>();
    return manage === '1';
}

/**
 * What the arrow (and a saved change) does on a step seen from inside the tow mode: it goes back to the profile, where the provider came
 * from. The setup's own screens share a stack, and the centre ("Submitted for review") may still be in it from an earlier visit, so a plain
 * `back` would land there. The stack is first emptied down to its first screen so nothing of the setup is left on top of the profile.
 */
export function useLeaveManage(): () => void {
    const router = useRouter();
    return useCallback(() => {
        if (router.canDismiss()) router.dismissAll();
        router.navigate('/(tabs)' as never);
    }, [router]);
}
