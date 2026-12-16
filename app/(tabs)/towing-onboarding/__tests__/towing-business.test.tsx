import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { OnboardingSnapshot } from '@/lib/towing/onboardingEngine';

import TowingBusinessScreen from '../business';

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
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn(), navigate: mockNavigate, dismissAll: mockDismissAll, canDismiss: () => mockCanDismiss }), useLocalSearchParams: () => mockParams }));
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

beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockCanDismiss = false;
    mockUpdateOrg.mockResolvedValue({});
    mockUpdateBranch.mockResolvedValue({});
    mockReload.mockResolvedValue(undefined);
    mockHook = { snapshot: SAVED, failed: [], loading: false, reload: mockReload };
});

describe('business step once it is saved: editable', () => {
    it('starts with what is on file in editable fields', () => {
        const tree = render(<TowingBusinessScreen />);
        expect(tree.getByDisplayValue('Tow Co')).toBeTruthy();
        expect(tree.getByDisplayValue('Tow Co LLC')).toBeTruthy();
        expect(tree.getByDisplayValue('Ana')).toBeTruthy();
        expect(tree.getByDisplayValue('+13055550100')).toBeTruthy();
        expect(tree.queryByDisplayValue('Doral yard')).toBeNull();
        expect(tree.queryByDisplayValue('1 Main St, Doral, FL')).toBeNull();
    });

    it('does not save until something changes', () => {
        const tree = render(<TowingBusinessScreen />);
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        expect(mockUpdateOrg).not.toHaveBeenCalled();
        expect(mockUpdateBranch).not.toHaveBeenCalled();
    });

    it('sends only the fields that changed', async () => {
        const tree = render(<TowingBusinessScreen />);
        fireEvent.changeText(tree.getByTestId('towing-business-contact'), 'Ana Perez');
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        await waitFor(() => expect(mockUpdateOrg).toHaveBeenCalledWith('t1', { contactPersonName: 'Ana Perez' }));
        expect(mockUpdateBranch).not.toHaveBeenCalled();
        await waitFor(() => expect(mockBack).toHaveBeenCalled());
        expect(mockReload).toHaveBeenCalled();
    });

    it('never touches the base: it is another step', async () => {
        const tree = render(<TowingBusinessScreen />);
        fireEvent.changeText(tree.getByTestId('towing-business-name'), 'Tow Co Miami');
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        await waitFor(() => expect(mockUpdateOrg).toHaveBeenCalledWith('t1', { name: 'Tow Co Miami' }));
        expect(mockUpdateBranch).not.toHaveBeenCalled();
    });

    it('does not let the name be emptied', () => {
        const tree = render(<TowingBusinessScreen />);
        fireEvent.changeText(tree.getByTestId('towing-business-name'), '');
        fireEvent.press(tree.getByText('towingOnboarding.business.saveChanges'));
        expect(mockUpdateOrg).not.toHaveBeenCalled();
    });
});

describe('business step the first time', () => {
    it('creates the business and nothing else: the base is the next step', async () => {
        mockCreateOrg.mockResolvedValue({ id: 't9' });
        mockHook = { snapshot: { ...SAVED, organization: null, branchCount: 0, branches: [] }, failed: [], loading: false, reload: mockReload };
        const tree = render(<TowingBusinessScreen />);
        fireEvent.changeText(tree.getByTestId('towing-business-name'), 'New Tow');
        fireEvent.press(tree.getByText('towingOnboarding.business.save'));
        await waitFor(() => expect(mockCreateOrg).toHaveBeenCalledWith({ name: 'New Tow' }));
        expect(mockCreateBranch).not.toHaveBeenCalled();
    });
});

describe('business step, seen from inside the tow mode', () => {
    it('shows the timeline and the step number in the first-time setup', () => {
        const tree = render(<TowingBusinessScreen />);
        expect(tree.getByLabelText('requestSteps.label')).toBeTruthy();
        expect(tree.getByText('REQUESTSTEPS.EYEBROW')).toBeTruthy();
    });

    it('shows neither once the provider is inside: it is the data to see or update, not a step', () => {
        mockParams = { manage: '1' };
        const tree = render(<TowingBusinessScreen />);
        expect(tree.queryByLabelText('requestSteps.label')).toBeNull();
        expect(tree.queryByText('REQUESTSTEPS.EYEBROW')).toBeNull();
        expect(tree.getByText('PROFILE.ROLETOWING')).toBeTruthy();
    });

    it('goes back to the profile with the arrow, whatever is left on the setup stack (the centre must not show up)', () => {
        mockParams = { manage: '1' };
        mockCanDismiss = true;
        const tree = render(<TowingBusinessScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockDismissAll).toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith('/(tabs)');
        expect(mockBack).not.toHaveBeenCalled();
    });

    it('keeps the plain back in the first-time setup, where the previous step is the right place', () => {
        const tree = render(<TowingBusinessScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockBack).toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
    });
});
