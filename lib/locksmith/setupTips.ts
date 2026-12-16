import type { OnboardingSnapshot, OnboardingSummary } from '@/lib/towing/onboardingEngine';
import { type SetupTip, setupTips } from '@/lib/towing/setupTips';

/**
 * What is left of the locksmith's setup, as tips for the dashboard: the same reading of the same state as the tow provider's (identity, business,
 * base, insurance, sending it), pointed at the locksmith's own screens. Empty when everything is in order.
 */
export function locksmithSetupTips(snapshot: OnboardingSnapshot | null, summary: OnboardingSummary, now: number = Date.now()): SetupTip[] {
    return setupTips(snapshot, summary, now).map((tip) => ({
        ...tip,
        route: {
            ...tip.route,
            pathname: tip.route.pathname.replace(/^\/towing-onboarding/, '/locksmith-onboarding'),
            ...(tip.route.params?.from === 'towing' ? { params: { ...tip.route.params, from: 'locksmith' } } : {}),
        },
    }));
}
