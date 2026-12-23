import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = { id: 'a1' };
let mockAppointments: Record<string, { status: string }> = { a1: { status: 'accepted' } };
let mockLoading = false;
const mockCancel = jest.fn();

jest.mock('expo-router', () => ({
    useRouter: () => ({ replace: mockReplace, dismissTo: mockDismissTo, back: jest.fn(), push: jest.fn() }),
    useLocalSearchParams: () => mockParams,
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/context/AppointmentsContext', () => ({
    useAppointments: () => ({ cancelAppointment: mockCancel, getAppointmentById: (id: string) => mockAppointments[id], isLoading: mockLoading }),
}));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ clearChatHistory: jest.fn() }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { role: 'user' } }) }));
jest.mock('@/lib/navigation/goBackOr', () => ({ goBackOr: jest.fn() }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('lucide-react-native', () => ({ Circle: () => null, Info: () => null }));

import CancelReasonScreen from '../../../app/(tabs)/appointments/cancel-reason';

describe('CancelReasonScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockParams = { id: 'a1' };
        mockAppointments = { a1: { status: 'accepted' } };
        mockLoading = false;
        mockCancel.mockResolvedValue(undefined);
    });

    it('shows the reasons for a request that can still be cancelled, and does not redirect', () => {
        const tree = render(<CancelReasonScreen />);
        expect(tree.getByText('appointments.cancelReason.owner.reasons.solved')).toBeTruthy();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('leaves for the list, showing nothing, when there is no request to cancel (a stale screen from the stack)', () => {
        mockAppointments = {};
        const tree = render(<CancelReasonScreen />);
        expect(tree.queryByText('appointments.cancelReason.owner.reasons.solved')).toBeNull();
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/appointments');
    });

    it('leaves too when the request is already cancelled or finished, or the screen has no id', () => {
        mockAppointments = { a1: { status: 'cancelled' } };
        render(<CancelReasonScreen />);
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/appointments');
        mockReplace.mockClear();
        mockParams = {};
        render(<CancelReasonScreen />);
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/appointments');
    });

    it('does not decide while the appointments are still loading', () => {
        mockAppointments = {};
        mockLoading = true;
        render(<CancelReasonScreen />);
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('cancels, then pops back to the list instead of navigating over it', async () => {
        const tree = render(<CancelReasonScreen />);
        fireEvent.press(tree.getByText('appointments.cancelReason.owner.reasons.solved'));
        await act(async () => { fireEvent.press(tree.getByText('appointments.list.cancelModalTitle')); });
        expect(mockCancel).toHaveBeenCalledWith('a1', 'appointments.cancelReason.owner.reasons.solved');
        expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/appointments');
        expect(mockReplace).not.toHaveBeenCalled();
    });
});
