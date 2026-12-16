import type { OnboardingSnapshot } from '../onboardingEngine';
import { summarize } from '../onboardingEngine';
import { setupRowStates } from '../setupSteps';

const NOW = Date.parse('2026-12-15T00:00:00Z');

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

const states = (s: OnboardingSnapshot) => setupRowStates(s, summarize(s), NOW);

describe('setupRowStates', () => {
    it('has every step done for a provider with everything in order, in the order of the setup', () => {
        expect(Object.entries(states(READY))).toEqual([['identity', 'done'], ['business', 'done'], ['base', 'done'], ['insurance', 'done'], ['legal', 'done']]);
    });

    it('marks what is missing as the provider\'s to do', () => {
        const s = states({ ...READY, kyc: { status: 'None', identityVerified: false }, branchCount: 0, insurancePolicies: [] });
        expect(s.identity).toBe('todo');
        expect(s.base).toBe('todo');
        expect(s.insurance).toBe('todo');
    });

    it('reads an insurance waiting for review as the platform\'s side, and a rejected or lapsing one as the provider\'s', () => {
        const policy = READY.insurancePolicies[0];
        expect(states({ ...READY, insurancePolicies: [{ ...policy, insuranceVerified: false }] }).insurance).toBe('pending');
        expect(states({ ...READY, insurancePolicies: [{ ...policy, insuranceVerified: false, declineReason: 'blurry' }] }).insurance).toBe('rejected');
        expect(states({ ...READY, insurancePolicies: [{ ...policy, expirationDate: '2020-01-01T00:00:00Z' }] }).insurance).toBe('expired');
        expect(states({ ...READY, insurancePolicies: [{ ...policy, expirationDate: '2026-12-30T00:00:00Z' }] }).insurance).toBe('expiringSoon');
    });

    it('has no terms row when the server has no texts, and asks for them when there is a new one', () => {
        expect(states({ ...READY, legalPolicies: { available: false, itemCount: 0, hasPending: false } })).not.toHaveProperty('legal');
        expect(states({ ...READY, legalPolicies: { available: true, itemCount: 1, hasPending: true } }).legal).toBe('todo');
    });
});
