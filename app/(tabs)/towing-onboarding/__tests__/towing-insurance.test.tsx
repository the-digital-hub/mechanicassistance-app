import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import { ApiError } from '@/lib/api/types';

import TowingInsuranceScreen from '../insurance';

const mockSave = jest.fn();
const mockBack = jest.fn();
const mockPick = jest.fn();

// `manage=1` is what the profile adds when the provider is inside and only looks at or updates what is on file.
let mockParams: Record<string, string> = {};
const mockNavigate = jest.fn();
const mockDismissAll = jest.fn();
let mockCanDismiss = false;
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn(), navigate: mockNavigate, dismissAll: mockDismissAll, canDismiss: () => mockCanDismiss }), useLocalSearchParams: () => mockParams }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/towing/useTowingOnboarding', () => ({ useTowingOnboarding: () => ({ snapshot: null, failed: [], loading: false, reload: jest.fn() }) }));
jest.mock('@/lib/dao/TowingProviderDAO', () => ({ towingProviderDAO: { saveInsurance: (...a: unknown[]) => mockSave(...a) } }));
jest.mock('@/lib/legal-documents', () => ({ pickAndUploadLegalDocument: (...a: unknown[]) => mockPick(...a) }));
const mockAlert = jest.fn();
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: (...a: unknown[]) => mockAlert(...a) }));
// The dates are picked on a calendar: this stands in for it, handing out the days the test queues.
let mockDays: string[] = [];
jest.mock('@/components/scheduled/DateTime', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pressable, Text } = require('react-native');
    return {
        DateField: ({ value, onToggle, accessibilityLabel }: { value: string; onToggle: () => void; accessibilityLabel: string }) => (
            <Pressable onPress={onToggle} testID={`date-${accessibilityLabel}`}><Text>{value || '-'}</Text></Pressable>
        ),
        CalendarPanel: ({ onChange, onClose }: { onChange: (k: string) => void; onClose: () => void }) => (
            <Pressable testID="calendar-pick" onPress={() => { onChange(mockDays.shift() as string); onClose(); }}><Text>pick</Text></Pressable>
        ),
    };
});

beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockCanDismiss = false;
    mockDays = [];
    mockSave.mockResolvedValue({});
});

describe('insurance step: the policy file', () => {
    it('offers the file the way a technician uploads theirs, as a liability-insurance document', async () => {
        mockPick.mockResolvedValue({ status: 'ok', document: { type: 'LIABILITY_INSURANCE', fileKey: 'k', fileUrl: 'u', originalName: 'policy.pdf' } });
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByTestId('legal-doc-upload'));
        await waitFor(() => expect(mockPick).toHaveBeenCalledWith('LIABILITY_INSURANCE', 'file'));
        await waitFor(() => expect(tree.getByText('policy.pdf')).toBeTruthy());
    });

    it('lets the provider photograph the paper instead of picking a file', async () => {
        mockPick.mockResolvedValue({ status: 'ok', document: { type: 'LIABILITY_INSURANCE', fileKey: 'k', fileUrl: 'u', originalName: 'document-1.jpg' } });
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByTestId('legal-doc-take-photo'));
        await waitFor(() => expect(mockPick).toHaveBeenCalledWith('LIABILITY_INSURANCE', 'camera'));
        await waitFor(() => expect(tree.getByText('document-1.jpg')).toBeTruthy());
    });

    it('shows why an upload failed, and lets the provider try again', async () => {
        mockPick.mockResolvedValue({ status: 'error', errorKey: 'setup.legalDocs.errorType' });
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByTestId('legal-doc-upload'));
        await waitFor(() => expect(tree.getByText('setup.legalDocs.errorType')).toBeTruthy());
    });

    it('keeps the data entry: the file does not replace it', async () => {
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByText('towingOnboarding.insurance.save'));
        expect(mockSave).not.toHaveBeenCalled();
    });

    it('takes the dates from a calendar, not from typing, and saves them as days', async () => {
        mockDays = ['2026-01-31', '2027-01-31'];
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.changeText(tree.getByTestId('towing-insurance-insured'), 'Tow Co');
        fireEvent.changeText(tree.getByTestId('towing-insurance-carrier'), 'Progressive');
        fireEvent.changeText(tree.getByTestId('towing-insurance-policy'), 'P-1');
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.effectiveDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.expirationDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByText('towingOnboarding.insurance.save'));
        await waitFor(() => expect(mockSave).toHaveBeenCalledWith({ insuredName: 'Tow Co', carrierName: 'Progressive', policyNumber: 'P-1', effectiveDate: '2026-01-31', expirationDate: '2027-01-31' }));
    });

    it('clears the end date when a later start is picked', () => {
        mockDays = ['2026-01-31', '2027-01-31', '2027-06-01'];
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.effectiveDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.expirationDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.effectiveDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        expect(tree.getByTestId('date-towingOnboarding.insurance.expirationDate').props.children).toBeTruthy();
        expect(tree.queryByText('2027-01-31')).toBeNull();
    });

    it('says plainly when the account is not allowed to save a policy, not "check the data"', async () => {
        mockDays = ['2026-01-31', '2027-01-31'];
        mockSave.mockRejectedValue(new ApiError(403, 'Missing required permission(s): insurance.write.any.', null));
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.changeText(tree.getByTestId('towing-insurance-insured'), 'Tow Co');
        fireEvent.changeText(tree.getByTestId('towing-insurance-carrier'), 'Progressive');
        fireEvent.changeText(tree.getByTestId('towing-insurance-policy'), 'P-1');
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.effectiveDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByTestId('date-towingOnboarding.insurance.expirationDate'));
        fireEvent.press(tree.getByTestId('calendar-pick'));
        fireEvent.press(tree.getByText('towingOnboarding.insurance.save'));
        await waitFor(() => expect(mockAlert).toHaveBeenCalled());
        expect(mockAlert.mock.calls[0][1]).toContain('towingOnboarding.insurance.saveForbidden');
        expect(mockBack).not.toHaveBeenCalled();
    });
});

describe('insurance step, seen from inside the tow mode', () => {
    it('shows the timeline and the step number in the first-time setup', () => {
        const tree = render(<TowingInsuranceScreen />);
        expect(tree.getByLabelText('requestSteps.label')).toBeTruthy();
    });

    it('shows neither once the provider is inside: it is the policy to see or update, not a step', () => {
        mockParams = { manage: '1' };
        const tree = render(<TowingInsuranceScreen />);
        expect(tree.queryByLabelText('requestSteps.label')).toBeNull();
        expect(tree.getByText('PROFILE.ROLETOWING')).toBeTruthy();
    });

    it('goes back to the profile with the arrow, whatever is left on the setup stack (the centre must not show up)', () => {
        mockParams = { manage: '1' };
        mockCanDismiss = true;
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockDismissAll).toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith('/(tabs)');
        expect(mockBack).not.toHaveBeenCalled();
    });

    it('keeps the plain back in the first-time setup, where the previous step is the right place', () => {
        const tree = render(<TowingInsuranceScreen />);
        fireEvent.press(tree.getByLabelText('a11y.back'));
        expect(mockBack).toHaveBeenCalled();
        expect(mockNavigate).not.toHaveBeenCalled();
    });
});
