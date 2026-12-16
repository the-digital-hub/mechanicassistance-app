import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { OnboardingSnapshot } from '@/lib/towing/onboardingEngine';

import TowingBaseScreen from '../base';

const mockUpdateOrg = jest.fn();
const mockUpdateBranch = jest.fn();
const mockCreateOrg = jest.fn();
const mockCreateBranch = jest.fn();
const mockReload = jest.fn();
const mockBack = jest.fn();
let mockHook: { snapshot: OnboardingSnapshot | null; failed: string[]; loading: boolean; reload: () => Promise<void> };

// `manage=1` is what the profile adds when the provider is inside and only looks at or updates what is on file.
let mockParams: Record<string, string> = {};
const mockNavigate = jest.fn();
const mockDismissAll = jest.fn();
let mockCanDismiss = false;
jest.mock('expo-router', () => ({
    useRouter: () => ({ back: mockBack, push: jest.fn(), navigate: mockNavigate, dismissAll: mockDismissAll, canDismiss: () => mockCanDismiss }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'u1' } }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/towing/useTowingOnboarding', () => ({ useTowingOnboarding: () => mockHook }));
jest.mock('@/lib/dao/TowingProviderDAO', () => ({
    towingProviderDAO: {
        updateOrganization: (...a: unknown[]) => mockUpdateOrg(...a),
        updateBranch: (...a: unknown[]) => mockUpdateBranch(...a),
        createOrganization: (...a: unknown[]) => mockCreateOrg(...a),
        createBranch: (...a: unknown[]) => mockCreateBranch(...a),
    },
}));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: jest.fn() }));

const SAVED: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 't1', name: 'Tow Co', type: 'towing', legalName: 'Tow Co LLC', contactName: 'Ana', contactPhone: '+13055550100' },
    branchCount: 1,
    branches: [{ id: 'b1', name: 'Doral yard', address: '1 Main St, Doral, FL', phone: null }],
    membersCount: 0,
    insurancePolicies: [],
    registeredDocuments: [],
    legalPolicies: { available: false, itemCount: 0, hasPending: false },
    connect: null,
};

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockParams = {};
    mockCanDismiss = false;
    mockUpdateBranch.mockResolvedValue({});
    mockCreateBranch.mockResolvedValue({});
    mockReload.mockResolvedValue(undefined);
    mockHook = { snapshot: SAVED, failed: [], loading: false, reload: mockReload };
});

describe('operating base step once it is saved: editable', () => {
    it('starts with the base on file, and none of the business fields', () => {
        const tree = render(<TowingBaseScreen />);
        expect(tree.getByDisplayValue('Doral yard')).toBeTruthy();
        expect(tree.getByDisplayValue('1 Main St, Doral, FL')).toBeTruthy();
        expect(tree.queryByDisplayValue('Tow Co LLC')).toBeNull();
    });

    it('does not save until something changes, and sends only what changed', async () => {
        const tree = render(<TowingBaseScreen />);
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        expect(mockUpdateBranch).not.toHaveBeenCalled();
        fireEvent.changeText(tree.getByTestId('towing-base-address'), '2 Side Rd, Miami, FL');
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        await waitFor(() => expect(mockUpdateBranch).toHaveBeenCalledWith('b1', { address: '2 Side Rd, Miami, FL' }));
        expect(mockUpdateOrg).not.toHaveBeenCalled();
        await waitFor(() => expect(mockBack).toHaveBeenCalled());
    });

    it('does not let the address be emptied', () => {
        const tree = render(<TowingBaseScreen />);
        fireEvent.changeText(tree.getByTestId('towing-base-address'), '');
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        expect(mockUpdateBranch).not.toHaveBeenCalled();
    });
});

describe('operating base: service area', () => {
    const slider = (tree: ReturnType<typeof render>) => tree.getByLabelText('towingOnboarding.base.areaLook');
    const step = (tree: ReturnType<typeof render>, actionName: 'increment' | 'decrement') => fireEvent(slider(tree), 'accessibilityAction', { nativeEvent: { actionName } });

    it('starts at the 100-mile maximum, with the hint', async () => {
        const tree = render(<TowingBaseScreen />);
        await waitFor(() => expect(slider(tree).props.accessibilityValue).toMatchObject({ min: 1, max: 100, now: 100 }));
        expect(tree.getByText('towingOnboarding.base.areaHint')).toBeTruthy();
    });

    it('saves a new radius on its own, without touching the base on the server', async () => {
        const tree = render(<TowingBaseScreen />);
        await waitFor(() => expect(slider(tree).props.accessibilityValue.now).toBe(100));
        step(tree, 'decrement');
        expect(slider(tree).props.accessibilityValue.now).toBe(95);
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        await waitFor(() => expect(mockBack).toHaveBeenCalled());
        expect(mockUpdateBranch).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem('towing.coverageRadius.v1.u1')).toBe('95');
    });

    it('starts at the radius saved before', async () => {
        await AsyncStorage.setItem('towing.coverageRadius.v1.u1', '30');
        const tree = render(<TowingBaseScreen />);
        await waitFor(() => expect(slider(tree).props.accessibilityValue.now).toBe(30));
    });

    it('does not let the save through when nothing, radius included, has changed', async () => {
        const tree = render(<TowingBaseScreen />);
        await waitFor(() => expect(slider(tree).props.accessibilityValue.now).toBe(100));
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        expect(mockBack).not.toHaveBeenCalled();
    });
});

describe('operating base step the first time', () => {
    it('creates the base, named after the business unless it is renamed', async () => {
        mockHook = { snapshot: { ...SAVED, branchCount: 0, branches: [] }, failed: [], loading: false, reload: mockReload };
        const tree = render(<TowingBaseScreen />);
        expect(tree.getByDisplayValue('Tow Co')).toBeTruthy();
        fireEvent.changeText(tree.getByTestId('towing-base-address'), '9 Bay Rd, Miami, FL');
        fireEvent.press(tree.getByText('towingOnboarding.business.save'));
        await waitFor(() => expect(mockCreateBranch).toHaveBeenCalledWith({ name: 'Tow Co', address: '9 Bay Rd, Miami, FL' }));
    });

    it('does not warn about a missing business while it is still being read', () => {
        mockHook = { snapshot: null, failed: [], loading: true, reload: mockReload };
        const tree = render(<TowingBaseScreen />);
        expect(tree.queryByTestId('towing-base-needs-business')).toBeNull();
    });

    it('asks for the business first when there is none', () => {
        mockHook = { snapshot: { ...SAVED, organization: null, branchCount: 0, branches: [] }, failed: [], loading: false, reload: mockReload };
        const tree = render(<TowingBaseScreen />);
        expect(tree.getByTestId('towing-base-needs-business')).toBeTruthy();
        fireEvent.changeText(tree.getByTestId('towing-base-address'), '9 Bay Rd, Miami, FL');
        fireEvent.press(tree.getByText('towingOnboarding.business.save'));
        expect(mockCreateBranch).not.toHaveBeenCalled();
    });
});

describe('base step, seen from inside the tow mode', () => {
    it('shows the timeline and the step number in the first-time setup', () => {
        const tree = render(<TowingBaseScreen />);
        expect(tree.getByLabelText('requestSteps.label')).toBeTruthy();
        expect(tree.getByText('REQUESTSTEPS.EYEBROW')).toBeTruthy();
    });

    it('shows neither once the provider is inside: it is the data to see or update, not a step', () => {
        mockParams = { manage: '1' };
        const tree = render(<TowingBaseScreen />);
        expect(tree.queryByLabelText('requestSteps.label')).toBeNull();
        expect(tree.queryByText('REQUESTSTEPS.EYEBROW')).toBeNull();
        expect(tree.getByText('PROFILE.ROLETOWING')).toBeTruthy();
    });

    it('goes back to the profile with the arrow, whatever is left on the setup stack (the centre must not show up)', () => {
        mockParams = { manage: '1' };
        mockCanDismiss = true;
        const tree = render(<TowingBaseScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockDismissAll).toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith('/(tabs)');
        expect(mockBack).not.toHaveBeenCalled();
    });

    it('keeps the plain back in the first-time setup, where the previous step is the right place', () => {
        const tree = render(<TowingBaseScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockBack).toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
    });
});
