import { act, render } from '@testing-library/react-native';
import React from 'react';

import { PartsRunCard } from '../PartsRunCard';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('expo-router', () => ({ useFocusEffect: (cb: () => void) => { require('react').useEffect(cb, [cb]); } }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: null }) }));
jest.mock('@/components/appointments/owner/OwnerRouteMap', () => ({ OwnerRouteMap: () => null }));

const approved = {
    id: 'r1', appointmentId: 'a1', status: 'approved', parts: [], store: { name: 'AutoZone', address: '1 Main St', latitude: 1, longitude: 2, phone: null },
    total: 40, reason: null, createdAt: '', respondedAt: '', paidAt: '', expiresAt: '', departedAt: '2026-12-08T15:00:00Z', returnedAt: null,
};
const mockDao = { getCurrent: jest.fn() };
jest.mock('@/lib/dao/PartsRequestDAO', () => ({ partsRequestDAO: { getCurrent: (...a: unknown[]) => mockDao.getCurrent(...a) } }));

describe('PartsRunCard', () => {
    beforeEach(() => jest.clearAllMocks());

    it('shows the store while the technician is out for the parts', async () => {
        mockDao.getCurrent.mockResolvedValue(approved);
        const tree = render(<PartsRunCard appointmentId="a1" enabled live mechanicName="Sam" />);
        expect(await tree.findByTestId('parts-run-card')).toBeTruthy();
        expect(tree.getByText('AutoZone')).toBeTruthy();
    });

    it('shows nothing before they head out, once they are back, or while the flag is off', async () => {
        mockDao.getCurrent.mockResolvedValue({ ...approved, departedAt: null });
        const before = render(<PartsRunCard appointmentId="a1" enabled live />);
        await act(async () => {});
        expect(before.queryByTestId('parts-run-card')).toBeNull();
        mockDao.getCurrent.mockResolvedValue({ ...approved, returnedAt: '2026-12-08T15:30:00Z' });
        const after = render(<PartsRunCard appointmentId="a1" enabled live />);
        await act(async () => {});
        expect(after.queryByTestId('parts-run-card')).toBeNull();
        mockDao.getCurrent.mockClear();
        const off = render(<PartsRunCard appointmentId="a1" enabled live={false} />);
        await act(async () => {});
        expect(off.queryByTestId('parts-run-card')).toBeNull();
        expect(mockDao.getCurrent).not.toHaveBeenCalled();
    });
});
