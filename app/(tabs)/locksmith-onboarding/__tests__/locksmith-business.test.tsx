import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import { ProviderVerticalProvider } from '@/lib/providers/vertical';
import type { OnboardingSnapshot } from '@/lib/towing/onboardingEngine';

import LocksmithBusinessScreen from '../business';

const mockCreateLocksmithOrg = jest.fn();
const mockCreateTowOrg = jest.fn();
const mockReload = jest.fn();
let mockHook: { snapshot: OnboardingSnapshot | null; failed: string[]; loading: boolean; reload: () => Promise<void> };

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn(), navigate: jest.fn(), dismissAll: jest.fn(), canDismiss: () => false }), useLocalSearchParams: () => ({}) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/towing/useTowingOnboarding', () => ({ useTowingOnboarding: () => mockHook }));
jest.mock('@/lib/dao/TowingProviderDAO', () => ({
    towingProviderDAO: { createOrganization: (...a: unknown[]) => mockCreateTowOrg(...a) },
    locksmithProviderDAO: { createOrganization: (...a: unknown[]) => mockCreateLocksmithOrg(...a) },
}));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: jest.fn() }));

const EMPTY: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: null,
    branchCount: 0,
    branches: [],
    membersCount: 0,
    insurancePolicies: [],
    registeredDocuments: [],
    legalPolicies: { available: false, itemCount: 0, hasPending: false },
    connect: null,
};

const screen = () => (
    <ProviderVerticalProvider vertical="locksmith">
        <LocksmithBusinessScreen />
    </ProviderVerticalProvider>
);

beforeEach(() => {
    jest.clearAllMocks();
    mockReload.mockResolvedValue(undefined);
    mockCreateLocksmithOrg.mockResolvedValue({ id: 'l9' });
    mockHook = { snapshot: EMPTY, failed: [], loading: false, reload: mockReload };
});

describe('the locksmith provider setup reads the same business step as a locksmith', () => {
    it('says its words, not the tow provider ones', () => {
        const tree = render(screen());
        expect(tree.getAllByText('locksmithOnboarding.business.title').length).toBeGreaterThan(0);
        expect(tree.queryByText('towingOnboarding.business.title')).toBeNull();
    });

    it('creates the business through the locksmith access, never the tow one', async () => {
        const tree = render(screen());
        fireEvent.changeText(tree.getByTestId('towing-business-name'), 'Key Co');
        fireEvent.press(tree.getByText('locksmithOnboarding.business.save'));
        await waitFor(() => expect(mockCreateLocksmithOrg).toHaveBeenCalledWith({ name: 'Key Co' }));
        expect(mockCreateTowOrg).not.toHaveBeenCalled();
    });

    it('names the role in the profile\'s words once the provider is inside', () => {
        const tree = render(screen());
        // Outside "manage" the step is numbered; the role name is the one of the locksmith.
        expect(tree.queryByText('PROFILE.ROLETOWING')).toBeNull();
    });
});
