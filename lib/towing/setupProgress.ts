import { type OnboardingSnapshot, type OnboardingSummary, resolveExpirationStatus } from './onboardingEngine';

export interface SetupProgress {
    done: number;
    total: number;
    complete: boolean;
}

/**
 * How much of the setup the provider has done, as the setup centre counts it: identity, business, base, insurance and, when the server has
 * texts, the terms. An insurance already sent and waiting for review (or about to lapse) is done from their side; a rejected or expired one
 * is not. Null while the state is not known yet.
 */
export function setupProgress(snapshot: OnboardingSnapshot | null, summary: OnboardingSummary, now: number = Date.now()): SetupProgress | null {
    if (!snapshot) return null;
    // The engine's step 3 joins insurance and terms, so the insurance is read on its own here: sent (a policy, or a certificate the technician
    // flow stored that was not declined) and neither rejected nor expired. One still waiting for review counts as done from their side.
    const statuses = snapshot.insurancePolicies.map((p) => resolveExpirationStatus(p.expirationDate, p.insuranceVerified, p.declineReason, 30, now));
    const activeDoc = snapshot.registeredDocuments.some((d) => d.type === 'LIABILITY_INSURANCE' && d.status !== 'declined');
    const sent = snapshot.insurancePolicies.length > 0 || activeDoc;
    const usable = statuses.length === 0 || statuses.some((st) => st !== 'rejected' && st !== 'expired');
    const insuranceDone = sent && usable;
    const legal = snapshot.legalPolicies;
    const steps = [
        !!summary.stepCompletion[1],
        !!summary.stepCompletion[2],
        snapshot.branchCount > 0,
        insuranceDone,
        ...(legal.available && legal.itemCount > 0 ? [!legal.hasPending] : []),
    ];
    const done = steps.filter(Boolean).length;
    return { done, total: steps.length, complete: done === steps.length };
}
