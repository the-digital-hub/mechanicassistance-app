import {
    getResumeStep,
    identityNeedsWork,
    resolveExpirationStatus,
    summarize,
    type OnboardingSnapshot,
} from '../onboardingEngine';

const NOW = Date.parse('2026-12-15T12:00:00.000Z');
const IN_DAYS = (n: number) => new Date(NOW + n * 86400000).toISOString();

const BASE: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'o1', name: 'Tow Co', type: 'towing', membershipRole: 'org_admin' },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: IN_DAYS(200), insuranceVerified: false }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 2, hasPending: false },
    connect: null,
};
const snap = (over: Partial<OnboardingSnapshot>): OnboardingSnapshot => ({ ...BASE, ...over });

describe('resolveExpirationStatus', () => {
    it('is rejected only while unverified and with a reason', () => {
        expect(resolveExpirationStatus(IN_DAYS(100), false, 'Blurry', 30, NOW)).toBe('rejected');
        expect(resolveExpirationStatus(IN_DAYS(100), true, 'Blurry', 30, NOW)).toBe('verified');
    });
    it('expires when the date has passed', () => {
        expect(resolveExpirationStatus(IN_DAYS(-1), true, null, 30, NOW)).toBe('expired');
        expect(resolveExpirationStatus(IN_DAYS(-1), false, null, 30, NOW)).toBe('expired');
    });
    it('warns within 30 days, only once verified', () => {
        expect(resolveExpirationStatus(IN_DAYS(10), true, null, 30, NOW)).toBe('expiring_soon');
        expect(resolveExpirationStatus(IN_DAYS(10), false, null, 30, NOW)).toBe('pending_review');
        expect(resolveExpirationStatus(IN_DAYS(90), true, null, 30, NOW)).toBe('verified');
    });
});

describe('identityNeedsWork', () => {
    it('asks again for anything but a clean approval', () => {
        expect(identityNeedsWork({ status: 'Approved', identityVerified: true })).toBe(false);
        expect(identityNeedsWork({ status: 'Approved', identityVerified: false })).toBe(true);
        expect(identityNeedsWork({ status: 'Declined', identityVerified: true })).toBe(true);
        expect(identityNeedsWork({ status: 'Expired', identityVerified: true })).toBe(true);
        expect(identityNeedsWork({ status: 'Revoked', identityVerified: true })).toBe(true);
        expect(identityNeedsWork({ status: 'Approved', identityVerified: true, requiresReverification: true })).toBe(true);
        expect(identityNeedsWork(null)).toBe(true);
    });
});

describe('resume step (AC-ONB-16)', () => {
    const resume = (s: OnboardingSnapshot) => summarize(s, NOW).resumeStep;

    it('has no server data yet: step 1', () => {
        expect(getResumeStep(null, {})).toBe(1);
        expect(summarize(null).resumeStep).toBe(1);
    });
    it('declined identity goes back to step 1, before anything else', () => {
        expect(resume(snap({ kyc: { status: 'Declined', identityVerified: false, declineReason: 'Blurry' } }))).toBe(1);
    });
    it('no towing business: step 2', () => {
        expect(resume(snap({ organization: null }))).toBe(2);
    });
    it('no insurance, a rejected or an expired one: step 3', () => {
        expect(resume(snap({ insurancePolicies: [] }))).toBe(3);
        expect(resume(snap({ insurancePolicies: [{ id: 'i', carrierName: 'A', policyNumber: '1', expirationDate: IN_DAYS(100), insuranceVerified: false, declineReason: 'No' }] }))).toBe(3);
        expect(resume(snap({ insurancePolicies: [{ id: 'i', carrierName: 'A', policyNumber: '1', expirationDate: IN_DAYS(-5), insuranceVerified: true }] }))).toBe(3);
    });
    it('a legal text still to accept: step 3', () => {
        expect(resume(snap({ legalPolicies: { available: true, itemCount: 2, hasPending: true } }))).toBe(3);
    });
    it('the payout never holds anyone back: with identity, business and insurance done it goes to review (6)', () => {
        expect(resume(snap({ connect: null }))).toBe(6);
        expect(resume(snap({ connect: { connected: false, detailsSubmitted: false, payoutsEnabled: false, canReceiveTransfers: false } }))).toBe(6);
    });
});

describe('summarize', () => {
    it('a fresh account is only registered', () => {
        const s = summarize(snap({ kyc: { status: 'Not Started', identityVerified: false }, organization: null, branchCount: 0, insurancePolicies: [] }), NOW);
        expect(s.accountRegistration).toBe('completed');
        expect(s.stage).toBe('registered');
        expect(s.providerOnboarding).toBe('not_started');
        expect(s.complianceStatus).toBe('not_submitted');
    });
    it('an insurance still being checked does not make the enrollment "submitted" until it is sent', () => {
        const s = summarize(snap({}), NOW); // insurance entered, unverified, enrollment not sent
        expect(s.complianceStatus).toBe('pending_review');
        expect(s.stage).toBe('onboarding_incomplete');
        expect(s.canSubmit).toBe(true);
    });
    it('part-way through is "onboarding incomplete"', () => {
        const s = summarize(snap({ insurancePolicies: [], branchCount: 0 }), NOW);
        expect(s.stage).toBe('onboarding_incomplete');
        expect(s.providerOnboarding).toBe('in_progress');
    });
    it('can submit only with identity, a towing business with a base, legal accepted, as org admin and not yet submitted', () => {
        expect(summarize(snap({}), NOW).canSubmit).toBe(true);
        expect(summarize(snap({ branchCount: 0 }), NOW).canSubmit).toBe(false);
        expect(summarize(snap({ legalPolicies: { available: true, itemCount: 1, hasPending: true } }), NOW).canSubmit).toBe(false);
        expect(summarize(snap({ organization: { id: 'o1', name: 'T', type: 'towing', membershipRole: 'org_member' } }), NOW).canSubmit).toBe(false);
        expect(summarize(snap({ organization: { id: 'o1', name: 'T', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-15' } }), NOW).canSubmit).toBe(false);
    });
    it('a business of another type is not a towing business', () => {
        const s = summarize(snap({ organization: { id: 'o1', name: 'Fleet', type: 'fleet' } }), NOW);
        expect(s.stepCompletion[2]).toBe(false);
    });
    it('submitted with a still-unverified insurance is "submitted for review"', () => {
        const s = summarize(snap({ organization: { id: 'o1', name: 'T', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-15' } }), NOW);
        expect(s.providerOnboarding).toBe('completed');
        expect(s.stage).toBe('submitted_for_review');
        expect(s.complianceStatus).toBe('pending_review');
    });
    it('verified identity and verified insurance is "compliance verified", and never goes further', () => {
        const s = summarize(snap({ insurancePolicies: [{ id: 'i', carrierName: 'A', policyNumber: '1', expirationDate: IN_DAYS(200), insuranceVerified: true }] }), NOW);
        expect(s.complianceStatus).toBe('verified');
        expect(s.stage).toBe('compliance_verified');
        expect(['subscription_active', 'operationally_eligible']).not.toContain(s.stage);
    });
    it('a policy about to expire is "expiring soon" but still compliant', () => {
        const s = summarize(snap({ insurancePolicies: [{ id: 'i', carrierName: 'A', policyNumber: '1', expirationDate: IN_DAYS(10), insuranceVerified: true }] }), NOW);
        expect(s.complianceStatus).toBe('expiring_soon');
        expect(s.stage).toBe('compliance_verified');
    });
    it('the insurance certificate of the technician flow counts as insurance, unless it was declined', () => {
        const withDoc = (status: 'pending' | 'approved' | 'declined') => summarize(snap({ insurancePolicies: [], registeredDocuments: [{ id: 'd', type: 'LIABILITY_INSURANCE', status }] }), NOW);
        expect(withDoc('pending').stepCompletion[3]).toBe(true);
        expect(withDoc('approved').stepCompletion[3]).toBe(true);
        expect(withDoc('declined').stepCompletion[3]).toBe(false);
        expect(withDoc('declined').complianceStatus).toBe('rejected');
    });
    it('the payout is optional: ready, pending verification, or later', () => {
        expect(summarize(snap({ connect: null }), NOW).payoutReadiness).toBe('optional_setup_later');
        expect(summarize(snap({ connect: { connected: true, detailsSubmitted: true, payoutsEnabled: false, canReceiveTransfers: false } }), NOW).payoutReadiness).toBe('pending_verification');
        expect(summarize(snap({ connect: { connected: true, detailsSubmitted: true, payoutsEnabled: true, canReceiveTransfers: true } }), NOW).payoutReadiness).toBe('ready');
        // and it never blocks submitting
        expect(summarize(snap({ connect: null }), NOW).canSubmit).toBe(true);
    });
});
