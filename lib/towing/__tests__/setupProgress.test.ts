import { type OnboardingSnapshot, summarize } from '../onboardingEngine';
import { setupProgress } from '../setupProgress';

const READY: OnboardingSnapshot = {
    userId: 'me',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'o1', name: 'Tow Co', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-01T00:00:00Z' },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: '2099-01-01T00:00:00Z', insuranceVerified: true }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};

const progress = (s: OnboardingSnapshot) => setupProgress(s, summarize(s));

describe('setupProgress', () => {
    it('is unknown until the state is read', () => {
        expect(setupProgress(null, summarize(null))).toBeNull();
    });

    it('counts every step when all is done', () => {
        expect(progress(READY)).toEqual({ done: 5, total: 5, complete: true });
    });

    it('counts a step the provider has not done as missing', () => {
        expect(progress({ ...READY, branchCount: 0 })).toEqual({ done: 4, total: 5, complete: false });
    });

    it('counts an insurance waiting for review as done from the provider\'s side', () => {
        const waiting = { ...READY, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false }] };
        expect(progress(waiting)?.complete).toBe(true);
    });

    it('does not count a rejected or expired insurance', () => {
        const rejected = { ...READY, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false, declineReason: 'Unreadable' }] };
        expect(progress(rejected)).toEqual({ done: 4, total: 5, complete: false });
        const expired = { ...READY, insurancePolicies: [{ ...READY.insurancePolicies[0], expirationDate: '2020-01-01T00:00:00Z' }] };
        expect(progress(expired)?.complete).toBe(false);
    });

    it('leaves the terms out when the server has none', () => {
        expect(progress({ ...READY, legalPolicies: { available: false, itemCount: 0, hasPending: false } })).toEqual({ done: 4, total: 4, complete: true });
    });

    it('counts pending terms as not done', () => {
        expect(progress({ ...READY, legalPolicies: { available: true, itemCount: 1, hasPending: true } })).toEqual({ done: 4, total: 5, complete: false });
    });
});
