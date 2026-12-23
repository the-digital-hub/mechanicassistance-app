/**
 * The towing provider's sign-up, as pure functions of what the server says. A port of the portal's engine
 * (`src/lib/onboarding/towing-onboarding.ts` in `mechanicassistance-portal-towing`, MA-TOWING-003/004), so the app and the portal
 * always agree on where a provider stands and where to resume.
 *
 * Two rules from 15-dic-2026 shape it (they replace the 2-dic handoff):
 * - MA-GLOBAL-TAX-DOCUMENTATION-001: tax documents (W-9, 1099) are managed by Stripe. They are never an onboarding step and never
 *   affect completion or the compliance review.
 * - MA-GLOBAL-PROVIDER-WALLET-001: the payout account is optional until the first withdrawal. It never holds a provider back.
 *
 * Nothing here is stored on the phone: progress is always recomputed from the server's snapshot.
 */

export type ComplianceStatus = 'not_submitted' | 'pending_review' | 'verified' | 'rejected' | 'expiring_soon' | 'expired';

/** The six stages a provider can be shown. Only the first four are ever reached today. */
export type ProviderStage = 'registered' | 'onboarding_incomplete' | 'submitted_for_review' | 'compliance_verified' | 'subscription_active' | 'operationally_eligible';

export type PayoutReadiness = 'ready' | 'pending_verification' | 'optional_setup_later';

export interface KycSnapshot {
    status: string;
    identityVerified: boolean;
    requiresReverification?: boolean;
    declineReason?: string | null;
    /** When the identity check was approved. */
    verifiedAt?: string | null;
}

export interface OrganizationSnapshot {
    id: string;
    name: string;
    type: string;
    onboardingCompletedAt?: string | null;
    membershipRole?: string | null;
    /** What the provider typed in the business step, to show it back. */
    legalName?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
}

/** An operating base as saved, to show it back. */
export interface BranchSnapshot {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
}

export interface InsuranceSnapshot {
    id: string;
    carrierName: string;
    policyNumber: string;
    expirationDate?: string | null;
    insuranceVerified: boolean;
    declineReason?: string | null;
}

/** A document the technician flow already stores (`GET /api/mechanic-documents`): the insurance certificate counts as insurance. */
export interface RegisteredDocumentSnapshot {
    id: string;
    type: string;
    status: 'pending' | 'approved' | 'declined';
}

export interface ConnectSnapshot {
    connected: boolean;
    detailsSubmitted: boolean;
    payoutsEnabled: boolean;
    canReceiveTransfers: boolean;
}

export interface OnboardingSnapshot {
    userId: string | null;
    kyc: KycSnapshot;
    organization: OrganizationSnapshot | null;
    branchCount: number;
    /** The bases themselves (a row per `branchCount`). Absent in a snapshot built before they were read. */
    branches?: BranchSnapshot[];
    membersCount: number;
    insurancePolicies: InsuranceSnapshot[];
    registeredDocuments: RegisteredDocumentSnapshot[];
    legalPolicies: { available: boolean; itemCount: number; hasPending: boolean };
    connect: ConnectSnapshot | null;
}

export interface OnboardingSummary {
    accountRegistration: 'completed' | 'incomplete';
    providerOnboarding: 'completed' | 'in_progress' | 'not_started';
    complianceStatus: ComplianceStatus;
    payoutReadiness: PayoutReadiness;
    stage: ProviderStage;
    /** 1 identity, 2 business, 3 legal + insurance, 4 base or team, 5 payout (optional), 6 review and submit. */
    resumeStep: number;
    completedSteps: number;
    totalSteps: number;
    stepCompletion: Record<number, boolean>;
    canSubmit: boolean;
}

export const TOTAL_STEPS = 6;

/** Insurance and the like: rejected, expired, expiring within `warningDays` (once verified), verified, or waiting for review. */
export function resolveExpirationStatus(
    expirationDate: string | null | undefined,
    verified: boolean,
    declineReason?: string | null,
    warningDays = 30,
    now: number = Date.now(),
): ComplianceStatus {
    if (declineReason && declineReason.trim().length > 0 && !verified) return 'rejected';
    if (expirationDate) {
        const expMs = Date.parse(expirationDate);
        if (!Number.isNaN(expMs)) {
            if (expMs < now) return 'expired';
            const daysLeft = (expMs - now) / (1000 * 60 * 60 * 24);
            if (verified && daysLeft <= warningDays) return 'expiring_soon';
        }
    }
    return verified ? 'verified' : 'pending_review';
}

/** The identity check has to be (re)done: never done, declined, expired, revoked or asked again. */
export function identityNeedsWork(kyc: KycSnapshot | null | undefined): boolean {
    return !kyc?.identityVerified || !!kyc?.requiresReverification || kyc?.status === 'Declined' || kyc?.status === 'Expired' || kyc?.status === 'Revoked';
}

/** The step a returning provider lands on, from the server's state only. The payout (step 5) never holds anyone back. */
export function getResumeStep(snapshot: OnboardingSnapshot | null, stepCompletion: Record<number, boolean>, now: number = Date.now()): number {
    if (!snapshot) return 1;
    if (identityNeedsWork(snapshot.kyc)) return 1;
    if (!snapshot.organization?.id) return 2;
    const hasBadInsurance = snapshot.insurancePolicies.some((p) => {
        const st = resolveExpirationStatus(p.expirationDate, p.insuranceVerified, p.declineReason, 30, now);
        return st === 'rejected' || st === 'expired';
    });
    if (!stepCompletion[3] || hasBadInsurance) return 3;
    return 6;
}

const EMPTY: OnboardingSummary = {
    accountRegistration: 'incomplete',
    providerOnboarding: 'not_started',
    complianceStatus: 'not_submitted',
    payoutReadiness: 'optional_setup_later',
    stage: 'registered',
    resumeStep: 1,
    completedSteps: 0,
    totalSteps: TOTAL_STEPS,
    stepCompletion: { 1: false, 2: false, 3: false, 4: false, 5: false, 6: false },
    canSubmit: false,
};

/** The independent tracks and the commercial stage. Honest by construction: it never reaches `subscription_active` or `operationally_eligible`. */
export function summarize(snapshot: OnboardingSnapshot | null, now: number = Date.now()): OnboardingSummary {
    if (!snapshot) return EMPTY;

    const accountRegistered = !!snapshot.userId;
    const kycVerified = !!snapshot.kyc?.identityVerified;
    const hasOrg = !!(snapshot.organization?.id && (snapshot.organization.type === 'towing' || snapshot.organization.type === 'locksmith'));
    const legal = snapshot.legalPolicies;
    const legalAccepted = legal.available && legal.itemCount > 0 && !legal.hasPending;

    const statuses = snapshot.insurancePolicies.map((p) => resolveExpirationStatus(p.expirationDate, p.insuranceVerified, p.declineReason, 30, now));
    const insuranceDocs = snapshot.registeredDocuments.filter((d) => d.type === 'LIABILITY_INSURANCE');
    const hasActiveInsuranceDoc = insuranceDocs.some((d) => d.status !== 'declined');
    const hasDeclinedInsuranceDoc = insuranceDocs.length > 0 && !hasActiveInsuranceDoc;

    const insuranceSubmitted = snapshot.insurancePolicies.length > 0 || hasActiveInsuranceDoc;
    const insuranceVerified = statuses.some((s) => s === 'verified' || s === 'expiring_soon');
    const insuranceExpired = snapshot.insurancePolicies.length > 0 && !insuranceVerified && statuses.every((s) => s === 'expired');
    const insuranceRejected = !insuranceVerified && ((snapshot.insurancePolicies.length > 0 && statuses.some((s) => s === 'rejected')) || (snapshot.insurancePolicies.length === 0 && hasDeclinedInsuranceDoc));
    const insuranceExpiringSoon = statuses.some((s) => s === 'expiring_soon');

    const connect = snapshot.connect;
    const connectReady = !!(connect ? (connect.canReceiveTransfers ?? connect.payoutsEnabled) : false);
    const payoutReadiness: PayoutReadiness = connectReady ? 'ready' : connect?.connected || connect?.detailsSubmitted ? 'pending_verification' : 'optional_setup_later';
    const submitted = !!snapshot.organization?.onboardingCompletedAt;

    const step1 = accountRegistered && kycVerified;
    const step2 = hasOrg;
    const step3 = insuranceSubmitted && !insuranceRejected && (!legal.available || legal.itemCount === 0 || legalAccepted);
    const step4 = hasOrg && (snapshot.branchCount > 0 || snapshot.membersCount > 0);
    const step5 = !!(connect?.detailsSubmitted || connectReady);
    const step6 = submitted;
    const stepCompletion: Record<number, boolean> = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };
    const completedSteps = Object.values(stepCompletion).filter(Boolean).length;

    let complianceStatus: ComplianceStatus = 'not_submitted';
    if (insuranceExpired || snapshot.kyc?.status === 'Expired') complianceStatus = 'expired';
    else if (insuranceRejected || snapshot.kyc?.status === 'Declined' || snapshot.kyc?.status === 'Revoked') complianceStatus = 'rejected';
    else if (kycVerified && insuranceVerified) complianceStatus = insuranceExpiringSoon ? 'expiring_soon' : 'verified';
    else if (insuranceSubmitted || snapshot.kyc?.status === 'In Review' || snapshot.kyc?.status === 'In Progress') complianceStatus = 'pending_review';

    let providerOnboarding: OnboardingSummary['providerOnboarding'] = 'not_started';
    if (submitted && step1 && step2 && step3) providerOnboarding = 'completed';
    else if (completedSteps > 0 || hasOrg || insuranceSubmitted) providerOnboarding = 'in_progress';

    let stage: ProviderStage = 'registered';
    if (complianceStatus === 'verified' || complianceStatus === 'expiring_soon') stage = 'compliance_verified';
    // Deliberately stricter than the portal's engine, which also says "submitted" for any pending review: a provider whose insurance is
    // being checked but who has not sent the enrollment must not read "Submitted for review" above a "Send for review" button.
    else if (submitted && step1 && step2 && insuranceSubmitted) stage = 'submitted_for_review';
    else if (accountRegistered) stage = completedSteps === 0 && !hasOrg ? 'registered' : 'onboarding_incomplete';

    const legalReady = !legal.available || !legal.hasPending;
    const role = snapshot.organization?.membershipRole;
    const canSubmit = step1 && hasOrg && snapshot.branchCount > 0 && legalReady && !submitted && (role === 'org_admin' || !role);

    return {
        accountRegistration: accountRegistered ? 'completed' : 'incomplete',
        providerOnboarding,
        complianceStatus,
        payoutReadiness,
        stage,
        resumeStep: getResumeStep(snapshot, stepCompletion, now),
        completedSteps,
        totalSteps: TOTAL_STEPS,
        stepCompletion,
        canSubmit,
    };
}
