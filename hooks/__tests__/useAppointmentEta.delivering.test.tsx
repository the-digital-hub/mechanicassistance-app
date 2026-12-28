import { renderHook, waitFor } from '@testing-library/react-native';

import { useAppointmentEta } from '../useAppointmentEta';

const mockGet = jest.fn();
jest.mock('@/lib/api/apiClient', () => ({ apiClient: { get: (...args: unknown[]) => mockGet(...args) } }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ socket: null }) }));

const eta = { available: true, minutesAway: 18, distanceKm: 12, etaTime: '2026-12-17T20:00:00Z', mechanicLat: 26.01, mechanicLng: -80.2, polyline: 'abc' };

describe('useAppointmentEta while a tow carries the vehicle', () => {
    beforeEach(() => mockGet.mockReset());

    it('does not follow an appointment that is in progress', async () => {
        const { result } = renderHook(() => useAppointmentEta('a1', 'in_progress'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mockGet).not.toHaveBeenCalled();
    });

    it('reads the route to the destination once the truck left with the vehicle on board', async () => {
        mockGet.mockResolvedValue(eta);
        const { result } = renderHook(() => useAppointmentEta('a1', 'in_progress', true));
        await waitFor(() => expect(result.current.minutesAway).toBe(18));
        expect(mockGet).toHaveBeenCalledWith('/api/appointments/a1/eta');
        expect(result.current.mechanicCoords).toEqual({ latitude: 26.01, longitude: -80.2 });
        expect(result.current.polyline).toBe('abc');
    });

    it('keeps following an accepted job as before', async () => {
        mockGet.mockResolvedValue(eta);
        const { result } = renderHook(() => useAppointmentEta('a2', 'accepted'));
        await waitFor(() => expect(result.current.minutesAway).toBe(18));
    });
});
