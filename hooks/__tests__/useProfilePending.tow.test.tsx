import { renderHook, waitFor } from '@testing-library/react-native';

import type { OnboardingSnapshot } from '@/lib/towing/onboardingEngine';
import { useProfilePending } from '../useProfilePending';

const mockLoad = jest.fn();

jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void | (() => void)) => { const React = require('react'); React.useEffect(cb, [cb]); } }));
jest.mock('@/context/VerificationContext', () => ({ useVerification: () => ({ isApproved: true, hasLoaded: true }) }));
jest.mock('@/hooks/useMembershipDue', () => ({ useMembershipDue: () => null }));
jest.mock('@/hooks/useLegalPending', () => ({ useLegalPending: () => false }));
jest.mock('@/lib/dao/MechanicDocumentsDAO', () => ({ mechanicDocumentsDAO: { list: jest.fn().mockResolvedValue([]) } }));
const mockLoadLocksmith = jest.fn();
jest.mock('@/lib/dao/TowingProviderDAO', () => ({
    towingProviderDAO: { loadSnapshot: (...a: unknown[]) => mockLoad(...a) },
    locksmithProviderDAO: { loadSnapshot: (...a: unknown[]) => mockLoadLocksmith(...a) },
}));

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
const tow = { id: 'me', role: 'mechanic', towMode: true } as never;

beforeEach(() => { mockLoad.mockReset(); mockLoadLocksmith.mockReset(); });

describe('useProfilePending, tow setup', () => {
    it('marks the setup as pending while a step is missing', async () => {
        mockLoad.mockResolvedValue({ snapshot: { ...READY, branchCount: 0 }, failed: [] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(result.current.towSetup).toBe(true));
    });

    it('does not mark it once the setup is complete', async () => {
        mockLoad.mockResolvedValue({ snapshot: READY, failed: [] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        expect(result.current.towSetup).toBe(false);
    });

    it('claims nothing when a read failed: it is not "nothing done"', async () => {
        mockLoad.mockResolvedValue({ snapshot: { ...READY, branchCount: 0 }, failed: ['branches'] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        expect(result.current.towSetup).toBe(false);
    });

    it('gives the name of the tow company, for the header of the profile', async () => {
        mockLoad.mockResolvedValue({ snapshot: READY, failed: [] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(result.current.towCompany).toBe('Tow Co'));
    });

    it('still gives the company when another read failed', async () => {
        mockLoad.mockResolvedValue({ snapshot: READY, failed: ['insurance'] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(result.current.towCompany).toBe('Tow Co'));
    });

    it('gives how each step stands, to list them under the setup group', async () => {
        mockLoad.mockResolvedValue({ snapshot: { ...READY, branchCount: 0 }, failed: [] });
        const { result } = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(result.current.towSteps.base).toBe('todo'));
        expect(result.current.towSteps.identity).toBe('done');
        expect(Object.keys(result.current.towSteps)).toEqual(['identity', 'business', 'base', 'insurance', 'legal']);
    });

    it('lists no steps when a read failed, nor for an account that is not a tow provider', async () => {
        mockLoad.mockResolvedValue({ snapshot: READY, failed: ['branches'] });
        const failed = renderHook(() => useProfilePending(tow));
        await waitFor(() => expect(mockLoad).toHaveBeenCalled());
        expect(failed.result.current.towSteps).toEqual({});
        const other = renderHook(() => useProfilePending({ id: 'me', role: 'user' } as never));
        expect(other.result.current.towSteps).toEqual({});
    });

    it('has no company for an account that is not a tow provider', () => {
        const { result } = renderHook(() => useProfilePending({ id: 'me', role: 'user' } as never));
        expect(result.current.towCompany).toBeNull();
    });

    it('does not even ask the server for an account that is not a tow provider', async () => {
        const { result } = renderHook(() => useProfilePending({ id: 'me', role: 'user' } as never));
        expect(mockLoad).not.toHaveBeenCalled();
        expect(result.current.towSetup).toBe(false);
    });
});

describe('useProfilePending, locksmith setup', () => {
    const locksmith = { id: 'me', role: 'user', locksmithMode: true } as never;
    const LOCKSMITH = { ...READY, organization: { ...READY.organization!, name: 'Key Co', type: 'locksmith' as const } };

    it("reads the locksmith's own business, never the tow one", async () => {
        mockLoadLocksmith.mockResolvedValue({ snapshot: { ...LOCKSMITH, branchCount: 0 }, failed: [] });
        const { result } = renderHook(() => useProfilePending(locksmith));
        await waitFor(() => expect(result.current.towCompany).toBe('Key Co'));
        expect(mockLoad).not.toHaveBeenCalled();
        expect(result.current.towSetup).toBe(true);
        expect(result.current.towSteps.base).toBe('todo');
    });

    it("gives none of the technician's pending things in the locksmith mode of a technician", async () => {
        mockLoadLocksmith.mockResolvedValue({ snapshot: LOCKSMITH, failed: [] });
        const { result } = renderHook(() => useProfilePending({ id: 'me', role: 'mechanic', locksmithMode: true } as never));
        await waitFor(() => expect(mockLoadLocksmith).toHaveBeenCalled());
        expect(result.current.ase).toBe(false);
        expect(result.current.legal).toBe(false);
    });

    it('does not carry the tow company over when the account changes from the tow mode to the locksmith one', async () => {
        mockLoad.mockResolvedValue({ snapshot: READY, failed: [] });
        mockLoadLocksmith.mockReturnValue(new Promise(() => undefined));
        const { result, rerender } = renderHook(({ user }: { user: never }) => useProfilePending(user), { initialProps: { user: tow } });
        await waitFor(() => expect(result.current.towCompany).toBe('Tow Co'));
        rerender({ user: locksmith });
        expect(result.current.towCompany).toBeNull();
        expect(result.current.towSteps).toEqual({});
    });
});
