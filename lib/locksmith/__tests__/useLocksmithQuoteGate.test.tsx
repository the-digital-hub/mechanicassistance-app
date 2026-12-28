import { renderHook } from '@testing-library/react-native';

import type { OnboardingSnapshot } from '@/lib/towing/onboardingEngine';
import { summarize } from '@/lib/towing/onboardingEngine';
import { useLocksmithQuoteGate } from '../useLocksmithQuoteGate';

const mockPush = jest.fn();
const mockAlert = jest.fn();
let mockSnapshot: OnboardingSnapshot | null = null;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: (...a: unknown[]) => mockAlert(...a) }));
const mockSummarize = (snapshot: OnboardingSnapshot) => summarize(snapshot);
jest.mock('@/lib/towing/useTowingOnboarding', () => ({
    useTowingOnboarding: () => ({ snapshot: mockSnapshot, summary: mockSnapshot ? mockSummarize(mockSnapshot) : { stage: 'not_started', complianceStatus: 'not_started', canSubmit: false } }),
}));

const FUTURE = '2099-01-01T00:00:00Z';
const READY: OnboardingSnapshot = {
    userId: 'me',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'l1', name: 'Key Co', type: 'locksmith', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-01T00:00:00Z' },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: FUTURE, insuranceVerified: true }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};
const REQUEST = { id: 'r1', type: 'immediate', assistanceType: 'locksmith', car: 'Kia', address: '1 Main St, Doral, FL', zip: '33166', userId: 'owner', status: 'pending' } as never;

beforeEach(() => {
    jest.clearAllMocks();
    mockSnapshot = READY;
});

describe('the locksmith quote gate', () => {
    it('opens the request as a locksmith one when nothing is left to do in the setup', () => {
        const { result } = renderHook(() => useLocksmithQuoteGate());
        expect(result.current.todo).toHaveLength(0);
        result.current.openRequest(REQUEST);
        expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({
            pathname: '/assist/r1',
            params: expect.objectContaining({ requestId: 'r1', assistanceType: 'locksmith', car: 'Kia', zip: '33166' }),
        }));
        expect(mockAlert).not.toHaveBeenCalled();
    });

    it('says what is missing, and not the request, when a step is still theirs to do', () => {
        mockSnapshot = { ...READY, branchCount: 0 };
        const { result } = renderHook(() => useLocksmithQuoteGate());
        expect(result.current.todo.map((tip) => tip.key)).toContain('base');
        result.current.openRequest(REQUEST);
        expect(mockPush).not.toHaveBeenCalled();
        expect(mockAlert).toHaveBeenCalledTimes(1);
        expect(mockAlert.mock.calls[0][0]).toBe('towingDashboard.requests.blockedTitle');
        expect(mockAlert.mock.calls[0][1]).toContain('towingDashboard.tips.base.title');
    });

    it('takes the provider to the locksmith\'s own screen, not the tow provider\'s', () => {
        mockSnapshot = { ...READY, branchCount: 0 };
        const { result } = renderHook(() => useLocksmithQuoteGate());
        result.current.goTo(result.current.todo[0]);
        const target = mockPush.mock.calls[0][0] as { pathname: string };
        expect(target.pathname).toBe('/locksmith-onboarding/base');
    });

    it('does not ask for the application to be sent: a locksmith operates without it', () => {
        mockSnapshot = { ...READY, organization: { ...READY.organization!, onboardingCompletedAt: undefined } };
        const { result } = renderHook(() => useLocksmithQuoteGate());
        // It is still a tip to finish, but nothing the request waits for.
        expect(result.current.tips.map((tip) => tip.key)).toContain('submit');
        expect(result.current.todo).toHaveLength(0);
        result.current.openRequest(REQUEST);
        expect(mockAlert).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/assist/r1' }));
    });

    it('does not stop an account that only waits for the platform\'s review', () => {
        mockSnapshot = { ...READY, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false }] };
        const { result } = renderHook(() => useLocksmithQuoteGate());
        expect(result.current.todo).toHaveLength(0);
        result.current.openRequest(REQUEST);
        expect(mockPush).toHaveBeenCalledTimes(1);
    });
});
