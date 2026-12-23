import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';
import { type OnboardingSnapshot, type OnboardingSummary, resolveExpirationStatus } from './onboardingEngine';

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

/** How one step of the setup stands. `pending` is on the platform's side (a review); `todo`, `rejected`, `expired` and `expiringSoon` are the provider's. */
export type SetupRowState = 'done' | 'todo' | 'optional' | 'rejected' | 'expired' | 'expiringSoon' | 'pending';

/**
 * The state of every step, in the order of `setupStepKeys`. The setup centre and the profile's setup group both read it, so a step is never
 * "done" in one and "missing" in the other. The insurance is read from the first policy; one still waiting for review is `pending`.
 */
export function setupRowStates(snapshot: OnboardingSnapshot | null, summary: OnboardingSummary, now: number = Date.now()): Partial<Record<SetupStepKey, SetupRowState>> {
    const policies = snapshot?.insurancePolicies ?? [];
    const policy = policies[0];
    const insuranceDocs = (snapshot?.registeredDocuments ?? []).filter((d) => d.type === 'LIABILITY_INSURANCE');
    const insurance: SetupRowState = summary.stepCompletion[3]
        ? policy
            ? ((): SetupRowState => {
                const status = resolveExpirationStatus(policy.expirationDate, policy.insuranceVerified, policy.declineReason, 30, now);
                return status === 'rejected' ? 'rejected' : status === 'expired' ? 'expired' : status === 'expiring_soon' ? 'expiringSoon' : status === 'verified' ? 'done' : 'pending';
            })()
            : 'pending'
        // Not complete: a policy the platform declined or that has lapsed is something to fix (the engine does not count it as done), not "missing".
        : policies.length > 0
            ? ((): SetupRowState => {
                const statuses = policies.map((p) => resolveExpirationStatus(p.expirationDate, p.insuranceVerified, p.declineReason, 30, now));
                return statuses.some((st) => st === 'rejected') ? 'rejected' : statuses.every((st) => st === 'expired') ? 'expired' : 'todo';
            })()
            : insuranceDocs.length > 0 && !insuranceDocs.some((d) => d.status !== 'declined') ? 'rejected' : 'todo';
    const legal = snapshot?.legalPolicies;
    const all: Record<SetupStepKey, SetupRowState> = {
        identity: summary.stepCompletion[1] ? 'done' : 'todo',
        business: summary.stepCompletion[2] ? 'done' : 'todo',
        base: snapshot && snapshot.branchCount > 0 ? 'done' : 'todo',
        insurance,
        legal: legal?.hasPending ? 'todo' : 'done',
        payout: summary.payoutReadiness === 'ready' ? 'done' : summary.payoutReadiness === 'pending_verification' ? 'pending' : 'optional',
    };
    const out: Partial<Record<SetupStepKey, SetupRowState>> = {};
    for (const key of setupStepKeys(snapshot)) out[key] = all[key];
    return out;
}
