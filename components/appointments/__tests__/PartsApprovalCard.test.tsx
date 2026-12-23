import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PartsApprovalCard } from '../PartsApprovalCard';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]); }, useRouter: () => ({ push: mockPush }) }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: null }) }));

const pending = {
    id: 'r1', appointmentId: 'a1', status: 'pending', parts: [{ label: 'Front brake pads', partNumber: 'BC1Z-2001-A', price: 89.5 }],
    store: { name: 'AutoZone', address: '1 Main St', latitude: 1, longitude: 2, phone: null }, total: 89.5, reason: null,
    createdAt: '', respondedAt: null, paidAt: null, expiresAt: '',
};
const mockDao = { getCurrent: jest.fn(), approve: jest.fn(), reject: jest.fn() };
jest.mock('@/lib/dao/PartsRequestDAO', () => ({ partsRequestDAO: { getCurrent: (...a: unknown[]) => mockDao.getCurrent(...a), approve: (...a: unknown[]) => mockDao.approve(...a), reject: (...a: unknown[]) => mockDao.reject(...a) } }));

describe('PartsApprovalCard', () => {
    beforeEach(() => jest.clearAllMocks());

    it('asks for extras in their own words, with no store, when a locksmith adds items on site', async () => {
        mockDao.getCurrent.mockResolvedValue({ ...pending, kind: 'extras', store: null, parts: [{ label: 'New key', price: 85 }], total: 85 });
        const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
        expect((await tree.findAllByText('New key')).length).toBe(2);
        expect(tree.getAllByText('appointments.partsApproval.extrasTitle').length).toBeGreaterThan(0);
        expect(tree.getAllByText('appointments.partsApproval.extrasSub').length).toBeGreaterThan(0);
        expect(tree.queryByText(/appointments.partsApproval.sub/)).toBeNull();
    });

    describe('with the price engine\'s total (extras of a locksmith)', () => {
        const extras = { ...pending, kind: 'extras', store: null, parts: [{ label: 'New key', price: 85 }], total: 85 };
        const priced = { ...extras, customerTotal: { basis: 'price', amount: '97.30', serviceAmount: '90.10', taxes: '7.20' } };

        it('shows the service with the fee inside, the taxes and the total, and not the price the locksmith typed', async () => {
            mockDao.getCurrent.mockResolvedValue(priced);
            const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
            expect((await tree.findAllByText('New key')).length).toBe(2);
            expect(tree.getAllByText('$90.10').length).toBe(2);
            expect(tree.getAllByText('$7.20').length).toBe(2);
            expect(tree.getAllByText('$97.30').length).toBe(2);
            expect(tree.queryByText('$85')).toBeNull();
            expect(tree.queryByText(/appointments.partsApproval.approve:{"total":85}/)).toBeNull();
            expect(tree.getAllByText('appointments.partsApproval.approve:{"total":"97.30"}').length).toBe(2);
        });

        it('approves with that exact total, so a price that moved is a 409', async () => {
            mockDao.getCurrent.mockResolvedValue(priced);
            mockDao.approve.mockResolvedValue({ ...priced, status: 'approved' });
            const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
            await tree.findAllByText('New key');
            await act(async () => { fireEvent.press(tree.getByTestId('parts-modal-approve')); });
            expect(mockDao.approve).toHaveBeenCalledWith('a1', 'r1', '97.30');
        });

        it('says the total changed on a 409 and reloads', async () => {
            const { ApiError } = jest.requireActual('@/lib/api/types');
            mockDao.getCurrent.mockResolvedValue(priced);
            mockDao.approve.mockRejectedValue(new ApiError(409, 'price_changed', null));
            const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
            await tree.findAllByText('New key');
            await act(async () => { fireEvent.press(tree.getByTestId('parts-modal-approve')); });
            expect(tree.getAllByText('appointments.partsApproval.changed').length).toBeGreaterThan(0);
            expect(mockDao.getCurrent.mock.calls.length).toBeGreaterThan(1);
        });

        it('keeps showing what the provider typed while the server sends no engine total', async () => {
            mockDao.getCurrent.mockResolvedValue(extras);
            const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
            await tree.findAllByText('New key');
            expect(tree.getAllByText('$85').length).toBeGreaterThan(0);
            expect(tree.queryByText('appointments.partsApproval.taxes')).toBeNull();
        });
    });

    it('renders nothing while the flag is off', async () => {
        mockDao.getCurrent.mockResolvedValue(pending);
        const tree = render(<PartsApprovalCard appointmentId="a1" enabled live={false} />);
        await act(async () => {});
        expect(tree.queryByTestId('parts-approval-card')).toBeNull();
        expect(mockDao.getCurrent).not.toHaveBeenCalled();
    });

    it('shows a pending request and approves it', async () => {
        mockDao.getCurrent.mockResolvedValue(pending);
        mockDao.approve.mockResolvedValue({ ...pending, status: 'approved' });
        const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
        expect((await tree.findAllByText('Front brake pads')).length).toBe(2);
        expect(tree.getByText('#BC1Z-2001-A')).toBeTruthy();
        await act(async () => { fireEvent.press(tree.getByTestId('parts-modal-approve')); });
        expect(mockDao.approve).toHaveBeenCalledWith('a1', 'r1', undefined); // no engine total: the old body, nothing else
        expect(tree.queryByTestId('parts-approval-card')).toBeNull(); // answered: the card goes away
    });

    it('declines a pending request', async () => {
        mockDao.getCurrent.mockResolvedValue(pending);
        mockDao.reject.mockResolvedValue({ ...pending, status: 'rejected' });
        const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
        await tree.findAllByText('Front brake pads');
        await act(async () => { fireEvent.press(tree.getAllByText('appointments.partsApproval.decline')[0]); });
        expect(mockDao.reject).toHaveBeenCalledWith('a1', 'r1');
        expect(tree.queryByTestId('parts-approval-card')).toBeNull();
    });

    it('offers to add another card when the payment does not go through', async () => {
        const { ApiError } = require('@/lib/api/types');
        mockDao.getCurrent.mockResolvedValue(pending);
        mockDao.approve.mockRejectedValue(new ApiError(402, 'declined', null));
        const tree = render(<PartsApprovalCard appointmentId="a1" enabled live />);
        await tree.findAllByText('Front brake pads');
        expect(tree.queryByTestId('parts-modal-add-card')).toBeNull(); // only after a failed payment
        await act(async () => { fireEvent.press(tree.getByTestId('parts-modal-approve')); });
        await act(async () => { fireEvent.press(tree.getByTestId('parts-add-card')); });
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/payment-cards', params: { returnTo: 'back' } });
    });
});
