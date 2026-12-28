import { type OnboardingSnapshot, summarize } from '@/lib/towing/onboardingEngine';
import { canQuote, setupTips } from '@/lib/towing/setupTips';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const FUTURE = '2027-12-01T00:00:00Z';
const DAY = 86400000;

const base: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'o1', name: 'Tow Co', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: null },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: FUTURE, insuranceVerified: true }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};
const keys = (s: OnboardingSnapshot | null) => (s ? setupTips(s, summarize(s, NOW), NOW) : []).map((t) => t.key);

describe('setupTips', () => {
    it('is empty without a snapshot and when everything is in order', () => {
        expect(setupTips(null, summarize(null, NOW), NOW)).toEqual([]);
        expect(keys({ ...base, organization: { ...base.organization!, onboardingCompletedAt: '2026-12-01T00:00:00Z' } })).toEqual([]);
    });

    it('asks for identity, then the business, then the base, in that order', () => {
        expect(keys({ ...base, kyc: { status: 'Not Started', identityVerified: false }, organization: null, branchCount: 0 })).toEqual(['identity', 'business']);
        expect(keys({ ...base, branchCount: 0 })).toEqual(['base']);
    });

    it('tells insurance apart: missing, to fix, waiting for review and about to expire', () => {
        expect(keys({ ...base, insurancePolicies: [] })).toContain('insurance');
        expect(keys({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false, expirationDate: new Date(NOW - DAY).toISOString() }] })).toContain('insuranceFix');
        expect(keys({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false, declineReason: 'Blurry' }] })).toContain('insuranceFix');
        expect(keys({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false }] })).toContain('insuranceWait');
        expect(keys({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], expirationDate: new Date(NOW + 10 * DAY).toISOString() }] })).toContain('insuranceExpiring');
    });

    it('reads a certificate registered through the document flow like the setup centre does', () => {
        const noPolicy = { ...base, insurancePolicies: [] };
        expect(keys({ ...noPolicy, registeredDocuments: [{ id: 'd1', type: 'LIABILITY_INSURANCE', status: 'pending' }] })).toContain('insuranceWait');
        expect(keys({ ...noPolicy, registeredDocuments: [{ id: 'd1', type: 'LIABILITY_INSURANCE', status: 'declined' }] })).toContain('insuranceFix');
        expect(keys({ ...noPolicy, registeredDocuments: [{ id: 'd1', type: 'DRIVERS_LICENSE', status: 'pending' }] })).toContain('insurance');
    });

    it('marks a review as waiting (nothing to do) and a missing step as a todo, each with its screen', () => {
        const waiting = setupTips({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false }] }, summarize({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false }] }, NOW), NOW);
        expect(waiting.find((t) => t.key === 'insuranceWait')).toMatchObject({ kind: 'waiting' });
        const todo = setupTips({ ...base, branchCount: 0 }, summarize({ ...base, branchCount: 0 }, NOW), NOW);
        expect(todo[0]).toMatchObject({ key: 'base', kind: 'todo', route: { pathname: '/towing-onboarding/base' } });
    });

    it('can quote only with verified compliance', () => {
        expect(canQuote(summarize(base, NOW))).toBe(true);
        // Verified, but the base is missing: there is still something to do.
        const noBase = { ...base, branchCount: 0 };
        expect(canQuote(summarize(noBase, NOW), setupTips(noBase, summarize(noBase, NOW), NOW))).toBe(false);
        expect(canQuote(summarize({ ...base, insurancePolicies: [] }, NOW))).toBe(false);
        expect(canQuote(summarize({ ...base, insurancePolicies: [{ ...base.insurancePolicies[0], insuranceVerified: false }] }, NOW))).toBe(false);
    });
});
