import { type OnboardingSnapshot, type OnboardingSummary, identityNeedsWork, resolveExpirationStatus } from '@/lib/towing/onboardingEngine';

/** What is left of the tow provider's setup, in the order a person would do it. */
export type SetupTipKey = 'identity' | 'business' | 'base' | 'insurance' | 'insuranceFix' | 'insuranceWait' | 'insuranceExpiring' | 'submit';

export interface SetupTip {
    key: SetupTipKey;
    /** `todo` is something the provider does; `waiting` is on the platform's side (a review), so it only informs. */
    kind: 'todo' | 'waiting';
    /** The screen that settles it. */
    route: { pathname: string; params?: Record<string, string> };
}

const ROUTES: Record<SetupTipKey, SetupTip['route']> = {
    identity: { pathname: '/verify-identity', params: { from: 'towing' } },
    business: { pathname: '/towing-onboarding/business' },
    base: { pathname: '/towing-onboarding/base' },
    insurance: { pathname: '/towing-onboarding/insurance' },
    insuranceFix: { pathname: '/towing-onboarding/insurance' },
    insuranceWait: { pathname: '/towing-onboarding' },
    insuranceExpiring: { pathname: '/towing-onboarding/insurance' },
    submit: { pathname: '/towing-onboarding' },
};

const WAITING: SetupTipKey[] = ['insuranceWait'];

/**
 * The tips the tow dashboard shows: what still keeps the account from quoting, and what is about to. Empty when everything is in order.
 * Read from the same snapshot as the setup centre, so the two never disagree.
 */
export function setupTips(snapshot: OnboardingSnapshot | null, summary: OnboardingSummary, now: number = Date.now()): SetupTip[] {
    if (!snapshot) return [];
    const keys: SetupTipKey[] = [];

    if (identityNeedsWork(snapshot.kyc)) keys.push('identity');
    if (!snapshot.organization?.id) keys.push('business');
    else if (snapshot.branchCount === 0) keys.push('base');

    // The same reading as the engine's: a certificate registered through the document flow counts as insurance sent, and a declined one as rejected.
    const states = snapshot.insurancePolicies.map((p) => resolveExpirationStatus(p.expirationDate, p.insuranceVerified, p.declineReason, 30, now));
    const insuranceDocs = snapshot.registeredDocuments.filter((d) => d.type === 'LIABILITY_INSURANCE');
    const verified = states.some((s) => s === 'verified' || s === 'expiring_soon');
    if (states.length === 0) {
        if (insuranceDocs.some((d) => d.status !== 'declined')) keys.push('insuranceWait');
        else keys.push(insuranceDocs.length > 0 ? 'insuranceFix' : 'insurance');
    } else if (!verified) {
        keys.push(states.some((s) => s === 'rejected' || s === 'expired') ? 'insuranceFix' : 'insuranceWait');
    } else if (states.some((s) => s === 'expiring_soon') && !states.some((s) => s === 'verified')) {
        keys.push('insuranceExpiring');
    }

    // Everything is in hand but the enrollment itself was never sent.
    if (summary.canSubmit && keys.every((k) => WAITING.includes(k))) keys.push('submit');

    return keys.map((key) => ({ key, kind: WAITING.includes(key) ? 'waiting' : 'todo', route: ROUTES[key] }));
}

/** The account can answer requests: its compliance is verified (an insurance about to expire still counts) and nothing is left for the provider to do. */
export function canQuote(summary: OnboardingSummary, tips: SetupTip[] = []): boolean {
    return (summary.complianceStatus === 'verified' || summary.complianceStatus === 'expiring_soon') && tips.every((tip) => tip.kind !== 'todo');
}
