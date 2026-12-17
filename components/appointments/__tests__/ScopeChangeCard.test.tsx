import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { ApiError } from '@/lib/api/types';
import { ScopeChangeCard } from '../ScopeChangeCard';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]); }, useRouter: () => ({ push: mockPush }) }));
let mockLastMessage: { type: string; payload: Record<string, unknown> } | null = null;
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: mockLastMessage }) }));

const mockDao = { getPending: jest.fn(), approve: jest.fn(), reject: jest.fn() };
jest.mock('@/lib/dao/ScopeChangeDAO', () => ({
    ...jest.requireActual('@/lib/dao/ScopeChangeDAO'),
    scopeChangeDAO: {
        getPending: (...a: unknown[]) => mockDao.getPending(...a),
        approve: (...a: unknown[]) => mockDao.approve(...a),
        reject: (...a: unknown[]) => mockDao.reject(...a),
    },
}));

const inThirtyMinutes = () => new Date(Date.now() + 30 * 60 * 1000).toISOString();
const pending = () => ({ change: { id: 'sc1', status: 'pending', proposedTotal: '180.00', expiresAt: inThirtyMinutes(), reason: 'The lock needs replacing' }, currentTotal: 150 });
const none = { change: null, currentTotal: 150 };

describe('ScopeChangeCard', () => {
    beforeEach(() => { jest.clearAllMocks(); mockLastMessage = null; });

    it('shows the current and the new price, what is held and the time left', async () => {
        mockDao.getPending.mockResolvedValue(pending());
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        expect(await tree.findByTestId('scope-change-card')).toBeTruthy();
        expect(tree.getByText('$150.00')).toBeTruthy();
        expect(tree.getByText('$180.00')).toBeTruthy();
        expect(tree.getByText('+$30.00')).toBeTruthy();
        expect(tree.getByText(/The lock needs replacing/)).toBeTruthy();
        expect(tree.getByText('appointments.scopeChange.subLocksmith')).toBeTruthy();
        expect(tree.getByTestId('scope-change-timer')).toBeTruthy();
        expect(tree.getByText('appointments.scopeChange.approve:{"amount":"30.00"}')).toBeTruthy();
    });

    it('says tow provider for a tow', async () => {
        mockDao.getPending.mockResolvedValue(pending());
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="towing" />);
        expect(await tree.findByText('appointments.scopeChange.subTowing')).toBeTruthy();
    });

    it('approves it, and the card goes away', async () => {
        mockDao.getPending.mockResolvedValueOnce(pending()).mockResolvedValue(none);
        mockDao.approve.mockResolvedValue({});
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await tree.findByTestId('scope-change-card');
        await act(async () => { fireEvent.press(tree.getByTestId('scope-change-approve')); });
        expect(mockDao.approve).toHaveBeenCalledWith('a1', 'sc1');
        expect(tree.queryByTestId('scope-change-card')).toBeNull();
    });

    it('declines it, keeping the original price', async () => {
        mockDao.getPending.mockResolvedValueOnce(pending()).mockResolvedValue(none);
        mockDao.reject.mockResolvedValue({});
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await tree.findByTestId('scope-change-card');
        await act(async () => { fireEvent.press(tree.getByTestId('scope-change-decline')); });
        expect(mockDao.reject).toHaveBeenCalledWith('a1', 'sc1');
        expect(tree.queryByTestId('scope-change-card')).toBeNull();
    });

    it('stays pending and offers a card when the payment is short (402)', async () => {
        mockDao.getPending.mockResolvedValue(pending());
        mockDao.approve.mockRejectedValue(new ApiError(402, 'card', null));
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await tree.findByTestId('scope-change-card');
        await act(async () => { fireEvent.press(tree.getByTestId('scope-change-approve')); });
        expect(tree.getByText('appointments.scopeChange.paymentFailed')).toBeTruthy();
        expect(tree.getByTestId('scope-change-card')).toBeTruthy();
        fireEvent.press(tree.getByTestId('scope-change-add-card'));
        expect(mockPush).toHaveBeenCalled();
    });

    it('says it expired when the server answers 409', async () => {
        mockDao.getPending.mockResolvedValueOnce(pending()).mockResolvedValue(none);
        mockDao.approve.mockRejectedValue(new ApiError(409, 'expired', null));
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await tree.findByTestId('scope-change-card');
        await act(async () => { fireEvent.press(tree.getByTestId('scope-change-approve')); });
        expect(tree.getByTestId('scope-change-expired')).toBeTruthy();
        expect(tree.queryByTestId('scope-change-card')).toBeNull();
    });

    it('renders nothing when nothing is pending or when it is switched off', async () => {
        mockDao.getPending.mockResolvedValue(none);
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await act(async () => {});
        expect(tree.queryByTestId('scope-change-card')).toBeNull();
        const off = render(<ScopeChangeCard requestId="a1" enabled={false} provider="locksmith" />);
        await act(async () => {});
        expect(off.queryByTestId('scope-change-card')).toBeNull();
    });

    it('reloads when the server says a price change was proposed', async () => {
        mockDao.getPending.mockResolvedValue(none);
        const tree = render(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        await act(async () => {});
        expect(mockDao.getPending).toHaveBeenCalledTimes(1);
        mockLastMessage = { type: 'assistance_update', payload: { id: 'a1', reason: 'scope_change_proposed', scopeChangeId: 'sc1' } };
        mockDao.getPending.mockResolvedValue(pending());
        tree.rerender(<ScopeChangeCard requestId="a1" enabled provider="locksmith" />);
        expect(await tree.findByTestId('scope-change-card')).toBeTruthy();
        expect(mockDao.getPending).toHaveBeenCalledTimes(2);
    });
});
