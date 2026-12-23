import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

import TowingOffersScreen, { ProviderOffersScreen } from '../towing-offers';

const mockGetById = jest.fn();
const mockGetOffers = jest.fn();
let mockSocket: { lastMessage: unknown; isConnected: boolean } = { lastMessage: null, isConnected: true };

jest.mock('expo-router', () => {
    const R = require('react');
    return {
        useFocusEffect: (cb: () => void | (() => void)) => R.useEffect(() => cb(), [cb]),
        useLocalSearchParams: () => ({ requestId: 'r1' }),
        useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
    };
});
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => mockSocket }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({
    assistanceDAO: { getById: (...a: unknown[]) => mockGetById(...a), getOffers: (...a: unknown[]) => mockGetOffers(...a) },
}));
jest.mock('@/lib/payments/usePaymentChoice', () => ({ usePaymentChoice: () => ({}) }));
jest.mock('@/components/scheduled/WaitingHub', () => ({ WaitingHub: () => null }));
jest.mock('@/components/ui/ConfirmationModal', () => ({ ConfirmationModal: () => null }));
jest.mock('@/components/ui/SkeletonCards', () => ({ SkeletonCards: () => null }));

const REQUEST = { id: 'r1', status: 'pending', createdAt: '2026-12-15T12:00:00.000Z' };

describe('TowingOffersScreen: live quotes', () => {
    beforeEach(() => {
        mockGetById.mockReset().mockResolvedValue(REQUEST);
        mockGetOffers.mockReset().mockResolvedValue([]);
        mockSocket = { lastMessage: null, isConnected: true };
    });

    it('reads the quotes again when a provider quotes on this request', async () => {
        const { rerender } = render(<TowingOffersScreen />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(1));

        mockSocket = { lastMessage: { type: 'offer_created', payload: { id: 'r1', offerId: 'o1', assistanceType: 'towing', status: 'pending', at: 'now' } }, isConnected: true };
        rerender(<TowingOffersScreen />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(2));
    });

    it('ignores a quote of another request', async () => {
        const { rerender } = render(<TowingOffersScreen />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(1));

        mockSocket = { lastMessage: { type: 'offer_created', payload: { id: 'other', offerId: 'o9' } }, isConnected: true };
        rerender(<TowingOffersScreen />);
        await act(async () => { await Promise.resolve(); });
        expect(mockGetOffers).toHaveBeenCalledTimes(1);
    });

    it('reads the quotes when the socket comes back, since events sent meanwhile are not resent', async () => {
        mockSocket = { lastMessage: null, isConnected: false };
        const { rerender } = render(<TowingOffersScreen />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(1));

        mockSocket = { lastMessage: null, isConnected: true };
        rerender(<TowingOffersScreen />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(2));
    });
});

describe('ProviderOffersScreen: the same screen for the locksmith', () => {
    beforeEach(() => {
        mockGetById.mockReset().mockResolvedValue(REQUEST);
        mockGetOffers.mockReset().mockResolvedValue([]);
        mockSocket = { lastMessage: null, isConnected: true };
    });

    it('reads the quotes of its own request when a locksmith quotes', async () => {
        const { rerender } = render(<ProviderOffersScreen service="locksmith" />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(1));
        mockSocket = { lastMessage: { type: 'offer_created', payload: { id: 'r1', offerId: 'o1', assistanceType: 'locksmith', status: 'pending', at: 'now' } }, isConnected: true };
        rerender(<ProviderOffersScreen service="locksmith" />);
        await waitFor(() => expect(mockGetOffers).toHaveBeenCalledTimes(2));
    });

    it('speaks with the words of its service when the quotes cannot be loaded', async () => {
        mockGetById.mockRejectedValue(new Error('offline'));
        const locksmith = render(<ProviderOffersScreen service="locksmith" />);
        await waitFor(() => expect(locksmith.getByText('locksmith.offers.errors.load')).toBeTruthy());
        locksmith.unmount();
        const tow = render(<ProviderOffersScreen service="towing" />);
        await waitFor(() => expect(tow.getByText('towing.offers.errors.load')).toBeTruthy());
    });
});
