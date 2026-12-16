import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';
import type { OnboardingSnapshot } from './onboardingEngine';

export type SetupStepKey = 'identity' | 'business' | 'base' | 'insurance' | 'legal' | 'payout';

/**
 * The steps of the tow provider's setup, in order. The centre and every step's screen build their timeline and their "STEP 3 · …" pill from
 * this one list, so the numbers always agree. Terms only show when the server has texts, and the payout only while its flag is on.
 */
export function setupStepKeys(snapshot: OnboardingSnapshot | null): SetupStepKey[] {
    const legal = snapshot?.legalPolicies;
    return [
        'identity',
        'business',
        'base',
        'insurance',
        ...(legal?.available && legal.itemCount > 0 ? (['legal'] as const) : []),
        ...(TOWING_FLAGS.PAYOUT_SETUP ? (['payout'] as const) : []),
    ];
}
