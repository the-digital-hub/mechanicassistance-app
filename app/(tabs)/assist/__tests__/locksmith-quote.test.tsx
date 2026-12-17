import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import RequestDetailScreen from '../[id]';

const mockGetById = jest.fn();
const mockGetOffers = jest.fn();
const mockSubmitLocksmith = jest.fn();
const mockSubmitTowing = jest.fn();
const mockMarkOffered = jest.fn();
const mockReplace = jest.fn();
const mockAlert = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: mockReplace, canGoBack: () => true }),
    useFocusEffect: jest.fn(),
}));
jest.mock('expo-router/react-navigation', () => ({
    CommonActions: { reset: (arg: unknown) => ({ type: 'RESET', arg }) },
    useNavigation: () => ({ setOptions: jest.fn(), dispatch: jest.fn() }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me', role: 'mechanic' } }) }));
jest.mock('@/context/AppointmentsContext', () => ({ useAppointments: () => ({ markOffered: mockMarkOffered }) }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: null }) }));
jest.mock('@/hooks/useVerifiedAction', () => ({ useVerifiedAction: () => (_action: string, fn: () => unknown) => fn }));
jest.mock('@/hooks/useAvailableToOffer', () => ({ useAvailableToOffer: () => async () => true }));
jest.mock('@/hooks/useRequestRoute', () => ({ useRequestRoute: () => ({ distKm: null, etaText: '' }) }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({
    assistanceDAO: {
        getById: (...a: unknown[]) => mockGetById(...a),
        getOffers: (...a: unknown[]) => mockGetOffers(...a),
        submitLocksmithOffer: (...a: unknown[]) => mockSubmitLocksmith(...a),
        submitTowingOffer: (...a: unknown[]) => mockSubmitTowing(...a),
        reject: jest.fn(),
        updateStatus: jest.fn(),
    },
}));
jest.mock('@/lib/dao/VideoCallDAO', () => ({ videoCallDAO: { getNow: jest.fn() } }));
jest.mock('@/lib/i18n/requestIssueLabel', () => ({ useRequestIssueLabel: () => '' }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('@/lib/navigation/goBackOr', () => ({ goBackOr: jest.fn() }));
jest.mock('@/components/ui/HeaderBackButton', () => ({ HeaderBackButton: () => null }));
jest.mock('@/components/ui/FixedLocationMap', () => ({ FixedLocationMap: () => null }));
jest.mock('@/components/towing/TowTripMap', () => ({ TowTripMap: () => null }));
jest.mock('@/components/video/VideoCallZoneNote', () => ({ VideoCallZoneNote: () => null }));
jest.mock('@/components/ui/RequestIssueText', () => ({ RequestIssueText: () => null }));
jest.mock('@/components/ui/KeyboardAwareScrollView', () => ({ KeyboardAwareScrollView: require('react-native').ScrollView }));
// The confirmation: its "yes" is a button here, and what it shows is the highlight the screen builds for it.
jest.mock('@/components/ui/ConfirmationModal', () => {
    const { Text, TouchableOpacity, View } = require('react-native');
    return {
        ConfirmationModal: ({ visible, onConfirm, highlight }: { visible: boolean; onConfirm: () => void; highlight?: { label: string; rows?: { label: string; value: string }[] } }) =>
            visible ? (
                <View testID="confirm-modal">
                    <Text testID="confirm-label">{highlight?.label}</Text>
                    {(highlight?.rows ?? []).map((r) => <Text key={r.label}>{`${r.label}=${r.value}`}</Text>)}
                    <TouchableOpacity onPress={onConfirm} testID="confirm-yes"><Text>yes</Text></TouchableOpacity>
                </View>
            ) : null,
    };
});

const REQUEST_PARAMS = {
    requestId: 'r1',
    type: 'immediate',
    assistanceType: 'locksmith',
    title: '',
    notes: '',
    car: '2008 HUMMER H2',
    address: '1 Main St, Weston, FL',
    zip: '33326',
    userId: 'owner',
    status: 'pending',
    locationLat: '26.1',
    locationLng: '-80.4',
};

async function open(params: Record<string, string> = {}) {
    mockParams = { id: 'r1', ...REQUEST_PARAMS, ...params };
    const tree = render(<RequestDetailScreen />);
    // The screen reads the request and its offers when it opens.
    await waitFor(() => expect(mockGetById).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    return tree;
}

beforeEach(() => {
    jest.clearAllMocks();
    mockGetById.mockResolvedValue({ id: 'r1', status: 'pending', assistanceType: 'locksmith', locksmithDetails: { situation: 'keys_locked_inside', lifeRiskDetected: true } });
    mockGetOffers.mockResolvedValue([]);
    mockSubmitLocksmith.mockResolvedValue(undefined);
});

describe('quoting a locksmith request', () => {
    it('shows the locksmith what happened and asks for a price and an arrival, not the technician\'s buttons', async () => {
        const tree = await open();
        expect(tree.getByTestId('towing-quote-form')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.list.kind')).toBeTruthy();
        await waitFor(() => expect(tree.getByTestId('locksmith-situation')).toBeTruthy());
        expect(tree.getByText('locksmith.situation.options.keys_locked_inside.title')).toBeTruthy();
        expect(tree.getByTestId('locksmith-life-risk')).toBeTruthy();
        // The technician's own accept button and date picker are not here.
        expect(tree.queryByText('requestDetail.acceptRequest')).toBeNull();
        expect(tree.queryByText('requestDetail.dayAvailability')).toBeNull();
        // A tow's destination does not apply.
        expect(tree.queryByTestId('tow-destination-address')).toBeNull();
    });

    it('keeps the street hidden, with the area and the zip', async () => {
        const tree = await open();
        expect(tree.queryByText(/1 Main St/)).toBeNull();
        expect(tree.getByText('Weston, FL · 33326')).toBeTruthy();
    });

    it('offers the short arrivals of a locksmith, not the tow\'s', async () => {
        const tree = await open();
        expect(tree.getByText('10 min')).toBeTruthy();
        expect(tree.getByText('20 min')).toBeTruthy();
        expect(tree.queryByText('1 h 30 min')).toBeNull();
        expect(tree.queryByText('2 h')).toBeNull();
    });

    it('does not let them quote their own request', async () => {
        const tree = await open({ userId: 'me' });
        expect(tree.getByTestId('towing-quote-own')).toBeTruthy();
        expect(tree.queryByTestId('towing-quote-form')).toBeNull();
    });

    it('sends the quote to the locksmith endpoint, then shows it under Pending as a locksmith request', async () => {
        const tree = await open();
        fireEvent.changeText(tree.getByTestId('towing-quote-price'), '85');
        fireEvent.press(tree.getByText('20 min'));
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        await waitFor(() => expect(tree.getByTestId('confirm-modal')).toBeTruthy());
        // What the provider is about to send, said back to them in the confirmation.
        expect(tree.getByTestId('confirm-label').props.children).toBe('locksmithDashboard.list.kind');
        expect(tree.getByText('towingDashboard.requests.quote.rowPrice=$85.00')).toBeTruthy();
        expect(tree.getByText('towingDashboard.requests.quote.rowEta=20 min')).toBeTruthy();
        // Nothing has gone out until they confirm.
        expect(mockSubmitLocksmith).not.toHaveBeenCalled();
        fireEvent.press(tree.getByTestId('confirm-yes'));
        await waitFor(() => expect(mockSubmitLocksmith).toHaveBeenCalledWith('r1', { price: '85.00', eta: '20 min' }));
        expect(mockSubmitTowing).not.toHaveBeenCalled();
        expect(mockMarkOffered).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', assistanceType: 'locksmith', status: 'offered', type: 'immediate', budget: '85.00', eta: '20 min' }));
        expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/appointments', params: { tab: 'pending' } });
    });

    it('cannot send before there is a price and an arrival', async () => {
        const tree = await open();
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        expect(tree.queryByTestId('confirm-modal')).toBeNull();
        fireEvent.changeText(tree.getByTestId('towing-quote-price'), '85');
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        expect(tree.queryByTestId('confirm-modal')).toBeNull();
        expect(mockSubmitLocksmith).not.toHaveBeenCalled();
    });

    it('explains a refusal of the server instead of pretending it went out', async () => {
        const { ApiError } = require('@/lib/api/types');
        mockSubmitLocksmith.mockRejectedValue(new ApiError(403, 'forbidden', null));
        const tree = await open();
        fireEvent.changeText(tree.getByTestId('towing-quote-price'), '85');
        fireEvent.press(tree.getByText('20 min'));
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        await waitFor(() => expect(tree.getByTestId('confirm-modal')).toBeTruthy());
        fireEvent.press(tree.getByTestId('confirm-yes'));
        await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('towingDashboard.requests.quote.forbidden'));
        expect(mockMarkOffered).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('shows the quote they already sent instead of the form', async () => {
        mockGetOffers.mockResolvedValue([{ id: 'o1', mechanicId: 'me', price: '85.00', eta: '20 min', status: 'submitted' }]);
        const tree = await open();
        await waitFor(() => expect(tree.getByTestId('tow-quote-sent')).toBeTruthy());
        expect(tree.queryByTestId('towing-quote-form')).toBeNull();
    });

    it('still sends a tow\'s quote to the tow endpoint, with the tow\'s own arrivals', async () => {
        mockGetById.mockResolvedValue({ id: 'r1', status: 'pending', assistanceType: 'towing' });
        const tree = await open({ assistanceType: 'towing' });
        expect(tree.getByText('2 h')).toBeTruthy();
        fireEvent.changeText(tree.getByTestId('towing-quote-price'), '150');
        fireEvent.press(tree.getByText('1 h'));
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        await waitFor(() => expect(tree.getByTestId('confirm-modal')).toBeTruthy());
        expect(tree.getByTestId('confirm-label').props.children).toBe('towingDashboard.requests.kind');
        fireEvent.press(tree.getByTestId('confirm-yes'));
        await waitFor(() => expect(mockSubmitTowing).toHaveBeenCalledWith('r1', { price: '150.00', eta: '1 h' }));
        expect(mockSubmitLocksmith).not.toHaveBeenCalled();
    });
});
