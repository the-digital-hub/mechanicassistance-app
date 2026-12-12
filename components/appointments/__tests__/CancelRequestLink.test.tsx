import { fireEvent, render } from '@testing-library/react-native';

import { CancelRequestLink, canCancelRequest } from '../CancelRequestLink';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));

describe('canCancelRequest', () => {
    it('allows every step up to the close-out, including while the provider is working', () => {
        expect(canCancelRequest('accepted')).toBe(true);
        expect(canCancelRequest('scheduled')).toBe(true);
        expect(canCancelRequest('pending')).toBe(true);
        expect(canCancelRequest('started')).toBe(true);
        expect(canCancelRequest('in_progress')).toBe(true);
        expect(canCancelRequest('awaiting_confirmation')).toBe(false);
        expect(canCancelRequest('disputed')).toBe(false);
        expect(canCancelRequest('completed')).toBe(false);
        expect(canCancelRequest('cancelled')).toBe(false);
        expect(canCancelRequest(undefined)).toBe(false);
    });
});

describe('CancelRequestLink', () => {
    beforeEach(() => mockPush.mockClear());

    it('confirms first, then opens the cancel-reason screen', () => {
        const { getByTestId, getByText } = render(<CancelRequestLink appointmentId="abc" />);

        fireEvent.press(getByTestId('cancel-request-link'));
        expect(mockPush).not.toHaveBeenCalled();

        fireEvent.press(getByText('appointments.list.yesCancel'));
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/appointments/cancel-reason', params: { id: 'abc' } });
    });

    it('does nothing when the owner answers No', () => {
        const { getByTestId, getByText } = render(<CancelRequestLink appointmentId="abc" />);

        fireEvent.press(getByTestId('cancel-request-link'));
        fireEvent.press(getByText('appointments.list.no'));
        expect(mockPush).not.toHaveBeenCalled();
    });
});
