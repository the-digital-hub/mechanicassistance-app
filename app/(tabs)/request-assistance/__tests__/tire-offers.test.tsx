import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ScheduledOffersScreen from '../scheduled-offers';

const mockGetById = jest.fn();
const mockGetOffers = jest.fn();

jest.mock('expo-router', () => {
    const R = require('react');
    return {
        useFocusEffect: (cb: () => void | (() => void)) => R.useEffect(() => cb(), [cb]),
        useLocalSearchParams: () => ({ requestId: 'r1' }),
        useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    };
});
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: null }) }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({
    assistanceDAO: { getById: (...a: unknown[]) => mockGetById(...a), getOffers: (...a: unknown[]) => mockGetOffers(...a) },
}));
jest.mock('@/lib/dao/PricingDAO', () => ({ pricingDAO: { getServiceCategories: () => Promise.resolve([]) } }));
jest.mock('@/lib/payments/usePaymentChoice', () => ({ usePaymentChoice: () => ({}) }));
jest.mock('@/components/scheduled/WaitingHub', () => {
    const { Text } = require('react-native');
    return { WaitingHub: ({ onCompare }: { onCompare: () => void }) => <Text onPress={onCompare}>compare</Text> };
});
jest.mock('@/components/scheduled/RequestAgainButton', () => ({ RequestAgainButton: () => null }));
jest.mock('@/components/ui/ConfirmationModal', () => ({ ConfirmationModal: () => null }));
jest.mock('@/components/ui/SkeletonCards', () => ({ SkeletonCards: () => null }));

const REQUEST = {
    id: 'r1',
    status: 'pending',
    assistanceType: 'tires',
    services: [{ code: 'new_tire_sale' }],
    offersCloseAt: '2099-01-02T00:00:00.000Z',
};
const OFFER = {
    id: 'o1',
    status: 'submitted',
    quoteType: 'final',
    fulfillmentModality: 'scheduled_in_shop',
    customerTotal: { amount: '1300.00', taxes: '0' },
    description: 'Modality: scheduled_in_shop | Tire: [NEW] 2x Michelin',
    parts: [
        { name: 'Pilot', condition: 'new', brand: 'Michelin', model: 'Pilot', size: '275/40R21', wheelTarget: 'front_axle', quantity: 2, unitPrice: 240 },
        { name: 'Used', condition: 'used', brand: 'Pirelli', size: '315/35R21', quantity: 1, unitPrice: 90, usedDisclosure: { dotCode: 'ABCD1224', treadDepth32nds: 7 } },
    ],
};

describe('offers of a tire request', () => {
    beforeEach(() => {
        mockGetById.mockReset().mockResolvedValue(REQUEST);
        mockGetOffers.mockReset().mockResolvedValue([OFFER]);
    });

    it('shows each tire as new or used, with what is known about the used one', async () => {
        const screen = render(<ScheduledOffersScreen />);
        await waitFor(() => expect(screen.getByText('compare')).toBeTruthy());
        fireEvent.press(screen.getByText('compare'));

        expect(screen.getByText('tires.offers.new')).toBeTruthy();
        expect(screen.getByText('tires.offers.used')).toBeTruthy();
        expect(screen.getByText('ABCD1224')).toBeTruthy();
        expect(screen.getByText('tires.offers.compareSub')).toBeTruthy();
        expect(screen.queryByText('scheduledOffers.compare.mostCoverage')).toBeNull();

        fireEvent.press(screen.getByText('scheduledOffers.compare.details'));
        expect(screen.getByText('$240.00')).toBeTruthy();
        expect(screen.queryByText(/Modality:/)).toBeNull();
    });
});
