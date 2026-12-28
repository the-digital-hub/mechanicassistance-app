import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

process.env.EXPO_PUBLIC_TIRE_CENTER = '1';

const mockCreate = jest.fn();
const mockUser = { id: 'u1', role: 'user', addresses: [{ id: 'a1', type: 'home', street: '1234 Sample Ave', city: 'Miami', state: 'FL', zip: '33131', locationLat: 25.76, locationLng: -80.19 }] };

jest.mock('expo-router', () => {
    const R = require('react');
    return {
        Redirect: () => null,
        useFocusEffect: (cb: () => void | (() => void)) => R.useEffect(() => cb(), [cb]),
        useLocalSearchParams: () => ({ entry: '1' }),
        useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
    };
});
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const fade = { duration: () => fade };
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: (c: unknown) => c },
        FadeIn: fade,
        FadeOut: fade,
        LinearTransition: fade,
        useSharedValue: (v: unknown) => ({ value: v }),
        useAnimatedStyle: () => ({}),
        withTiming: (v: unknown) => v,
    };
});
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: mockUser }) }));
jest.mock('@/context/AppointmentsContext', () => ({ useAppointments: () => ({ refresh: jest.fn() }) }));
jest.mock('@/lib/payments/usePaymentChoice', () => ({ usePaymentChoice: () => ({ selectedId: 'card1' }) }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { create: (...a: unknown[]) => mockCreate(...a) } }));
jest.mock('@/lib/dao/VehicleDAO', () => ({
    vehicleDAO: {
        getByUser: () => Promise.resolve([{ id: 'v1', make: 'BMW', model: 'X5', year: 2022, plate: 'ABC123', vin: '', color: '', details: '', frontTires: '275/40R21', rearTires: '315/35R21' }]),
        update: () => Promise.resolve(),
    },
}));
jest.mock('@/components/HeaderBell', () => ({ HeaderBell: () => null }));
jest.mock('@/components/ui/ConfirmationModal', () => ({ ConfirmationModal: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TireCenterScreen = require('../tires').default;

describe('Tire Center request screen', () => {
    it('walks the six steps and publishes a scheduled tire request', async () => {
        mockCreate.mockResolvedValue({ id: 'r1', refCode: 'AS-TEST01' });
        const screen = render(<TireCenterScreen />);
        const tap = (text: string | RegExp) => fireEvent.press(screen.getAllByText(text).slice(-1)[0]);
        const next = () => tap('scheduled.next');

        await waitFor(() => screen.getByText(/BMW/));
        tap(/BMW/);
        next();
        tap('tires.catalog.new_tire_sale');
        next();
        // The sizes come from the saved vehicle.
        expect(screen.getByDisplayValue('275/40R21')).toBeTruthy();
        tap('tires.wheels.front_left');
        tap('tires.condition.new');
        next();
        tap('tires.location.modeShop');
        tap(/1234 Sample Ave/);
        await waitFor(() => screen.getByText('scheduled.location.change'));
        next();
        next();
        tap('tires.review.send');

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][0]).toMatchObject({
            assistanceType: 'tires',
            modality: 'scheduled_in_shop',
            locationLat: 25.76,
            paymentMethodId: 'card1',
            tireDetails: { requestedServices: ['new_tire_sale'], selectedWheels: ['front_left'], rearTireSize: '315/35R21', conditionPreference: 'new' },
        });
        await waitFor(() => screen.getByText('#AS-TEST01'));
    });
});
