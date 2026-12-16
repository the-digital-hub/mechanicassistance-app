import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

import type { EarningRow } from '@/lib/payments/useEarnings';

import { EarningItemCard } from '../EarningItemCard';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
        i18n: { language: 'en' },
    }),
}));
jest.mock('@/lib/dao/WalletDAO', () => ({ walletDAO: {} }));
const mockGetById = jest.fn();
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { getById: (...a: unknown[]) => mockGetById(...a) } }));
const mockReverse = jest.fn();
jest.mock('expo-location', () => ({ reverseGeocodeAsync: (...a: unknown[]) => mockReverse(...a) }));

const BASE: EarningRow = {
    id: 'e1',
    assistanceRequestId: '66e5f449-87c6-4796-836f-b069f2f694e1',
    grossAmount: '200.00',
    platformFee: '51.00',
    netAmount: '149.00',
    currency: 'usd',
    status: 'ready',
    settledAt: null,
    createdAt: '2026-10-16T16:17:00.000Z',
    job: {
        id: '66e5f449-87c6-4796-836f-b069f2f694e1',
        assistanceType: 'immediate',
        title: 'Immediate Assistance',
        address: '3539 NW 82nd Terrace, Pembroke Pines, FL, 33024',
        createdAt: '2026-10-16T16:17:00.000Z',
        isVideoCall: false,
    },
};

describe('EarningItemCard', () => {
    it('shows the job, its location, the net amount and the status, never the fee', () => {
        const { getByText, queryByText } = render(<EarningItemCard row={BASE} />);
        getByText('Immediate Assistance');
        getByText(/payments\.activity\.location .*Pembroke Pines/);
        getByText('$149.00');
        getByText('payments.status.ready');
        expect(queryByText('$51.00')).toBeNull();
        expect(queryByText('$200.00')).toBeNull();
    });

    it('says the request details are unavailable when the job could not be read', () => {
        const { getByText } = render(<EarningItemCard row={{ ...BASE, job: null, status: 'pending' }} />);
        getByText('payments.activity.fallbackTitle');
        getByText('payments.activity.unavailable');
        getByText('payments.statusHint.pending');
    });
    it('calls an auto parts payment by what it is, so it does not look like the service', () => {
        const { getByText, queryByText, getByTestId } = render(<EarningItemCard row={{ ...BASE, purpose: 'parts' }} />);
        getByText('payments.activity.partsTitle');
        getByTestId('earning-parts-badge');
        expect(queryByText('Immediate Assistance')).toBeNull();
    });
    it('keeps the service row as it was for service, scope changes and rows with no purpose', () => {
        for (const purpose of [undefined, 'service', 'scope_change'] as const) {
            const { getByText, queryByTestId, unmount } = render(<EarningItemCard row={{ ...BASE, purpose }} />);
            getByText('Immediate Assistance');
            expect(queryByTestId('earning-parts-badge')).toBeNull();
            unmount();
        }
    });
    it('shows the real street when the stored address is only "My Current Location"', async () => {
        mockGetById.mockResolvedValue({ id: 'r9', locationLat: 25.9, locationLng: -80.4 });
        mockReverse.mockResolvedValue([{ streetNumber: '1136', street: 'Skylark Dr', city: 'Weston', region: 'FL' }]);
        const row = { ...BASE, assistanceRequestId: 'r9', job: { ...BASE.job!, id: 'r9', address: 'My Current Location' } };
        const { getByText, queryByText } = render(<EarningItemCard row={row} />);
        getByText(/My Current Location/); // until the street arrives
        await waitFor(() => getByText(/1136 Skylark Dr, Weston, FL/));
        expect(queryByText(/My Current Location/)).toBeNull();
    });
    it('keeps "My Current Location" when the street cannot be found', async () => {
        mockGetById.mockResolvedValue({ id: 'r10' });
        const row = { ...BASE, assistanceRequestId: 'r10', job: { ...BASE.job!, id: 'r10', address: 'My Current Location' } };
        const { getByText } = render(<EarningItemCard row={row} />);
        await waitFor(() => expect(mockGetById).toHaveBeenCalledWith('r10'));
        getByText(/My Current Location/);
    });
});
