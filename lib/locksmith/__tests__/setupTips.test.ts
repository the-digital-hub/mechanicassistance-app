import { type OnboardingSnapshot, summarize } from '@/lib/towing/onboardingEngine';

import { locksmithSetupTips } from '../setupTips';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const FUTURE = '2027-12-01T00:00:00Z';

const base: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'o1', name: 'Key Co', type: 'locksmith', membershipRole: 'org_admin', onboardingCompletedAt: null },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: FUTURE, insuranceVerified: true }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};
const tips = (s: OnboardingSnapshot) => locksmithSetupTips(s, summarize(s, NOW), NOW);

describe('the locksmith setup tips', () => {
    it('is empty without a snapshot and when everything is in order', () => {
        expect(locksmithSetupTips(null, summarize(null, NOW), NOW)).toEqual([]);
        expect(tips({ ...base, organization: { ...base.organization!, onboardingCompletedAt: '2026-12-01T00:00:00Z' } })).toEqual([]);
    });

    it('points every step at the locksmith\'s own screens, never the tow provider\'s', () => {
        const all = tips({ ...base, kyc: { status: 'Not Started', identityVerified: false }, organization: null, branchCount: 0, insurancePolicies: [] });
        expect(all.map((t) => t.key)).toEqual(['identity', 'business', 'insurance']);
        expect(all.find((t) => t.key === 'business')?.route.pathname).toBe('/locksmith-onboarding/business');
        expect(all.find((t) => t.key === 'insurance')?.route.pathname).toBe('/locksmith-onboarding/insurance');
        expect(JSON.stringify(all)).not.toContain('towing');
    });

    it('opens the identity check as a locksmith\'s', () => {
        const identity = tips({ ...base, kyc: { status: 'Not Started', identityVerified: false } })[0];
        expect(identity.route).toEqual({ pathname: '/verify-identity', params: { from: 'locksmith' } });
    });

    it('sends the base to the locksmith\'s base screen and keeps what is only a wait as a wait', () => {
        expect(tips({ ...base, branchCount: 0 })[0].route.pathname).toBe('/locksmith-onboarding/base');
        const waiting = tips({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false }] })[0];
        expect(waiting.key).toBe('insuranceWait');
        expect(waiting.kind).toBe('waiting');
        expect(waiting.route.pathname).toBe('/locksmith-onboarding');
    });
});
