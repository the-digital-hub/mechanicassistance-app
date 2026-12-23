import { renderHook } from '@testing-library/react-native';

const mockStartBg = jest.fn(() => Promise.resolve());
const mockStopBg = jest.fn(() => Promise.resolve());
jest.mock('@/lib/location/backgroundLocationTask', () => ({ startBackgroundLocation: (...a: unknown[]) => mockStartBg(...(a as [])), stopBackgroundLocation: () => mockStopBg() }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ sendMessage: jest.fn() }) }));
jest.mock('expo-location', () => ({
    requestForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' })),
    watchPositionAsync: jest.fn(() => Promise.resolve({ remove: jest.fn() })),
}));

import { useMechanicLocationBroadcast } from '@/hooks/useMechanicLocationBroadcast';

describe('useMechanicLocationBroadcast: parts run', () => {
    beforeEach(() => { mockStartBg.mockClear(); mockStopBg.mockClear(); });

    it('follows an in_progress job while the technician is out for parts', () => {
        renderHook(() => useMechanicLocationBroadcast({ appointmentId: 'a1', status: 'in_progress', role: 'mechanic', partsRun: true }));
        expect(mockStartBg).toHaveBeenCalledWith('a1');
    });

    it('does not follow an in_progress job without a parts run', () => {
        renderHook(() => useMechanicLocationBroadcast({ appointmentId: 'a1', status: 'in_progress', role: 'mechanic' }));
        expect(mockStartBg).not.toHaveBeenCalled();
    });

    it('stops when the technician is back', () => {
        const { rerender } = renderHook((p: { partsRun: boolean }) => useMechanicLocationBroadcast({ appointmentId: 'a1', status: 'in_progress', role: 'mechanic', partsRun: p.partsRun }), { initialProps: { partsRun: true } });
        rerender({ partsRun: false });
        expect(mockStopBg).toHaveBeenCalled();
    });

    it('never follows a video call', () => {
        renderHook(() => useMechanicLocationBroadcast({ appointmentId: 'a1', status: 'in_progress', role: 'mechanic', partsRun: true, isVideoCall: true }));
        expect(mockStartBg).not.toHaveBeenCalled();
    });
});
