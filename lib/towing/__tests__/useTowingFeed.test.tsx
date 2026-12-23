import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useTowingFeed } from '../useTowingFeed';

const mockFeed = jest.fn();
const mockPermission = jest.fn();
const mockLast = jest.fn();
const mockFix = jest.fn();

jest.mock('expo-location', () => ({
    getForegroundPermissionsAsync: () => mockPermission(),
    getLastKnownPositionAsync: () => mockLast(),
}));
jest.mock('@/lib/location/currentPosition', () => ({ getCurrentPositionOrNull: () => mockFix() }));
jest.mock('expo-router', () => {
    const React = require('react');
    return { useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) };
});
// The on-screen alert for a new request (its own test): here it only must not load the sound player.
jest.mock('@/lib/notifications/useNewRequestAlert', () => ({ useNewRequestAlert: jest.fn() }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: null }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { getTowingFeed: (...a: unknown[]) => mockFeed(...a) } }));

const coords = (lat: number, lng: number) => ({ coords: { latitude: lat, longitude: lng } });

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockFeed.mockResolvedValue([{ id: 'a' }]);
    mockPermission.mockResolvedValue({ granted: true });
    mockLast.mockResolvedValue(null);
    mockFix.mockResolvedValue(null);
});

describe('useTowingFeed', () => {
    it('asks for the list with the last known position, without waiting for a fresh fix', async () => {
        mockLast.mockResolvedValue(coords(25.7, -80.2));
        // A fresh fix that never arrives must not hold the list back.
        mockFix.mockReturnValue(new Promise(() => {}));
        const { result } = renderHook(() => useTowingFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockFeed).toHaveBeenCalledTimes(1);
        expect(mockFeed).toHaveBeenCalledWith({ lat: 25.7, lng: -80.2, radiusMiles: 100 });
        expect(result.current.loading).toBe(false);
    });

    it('with no known position shows the list at once, then narrows it when a fix arrives', async () => {
        let arrive: (v: unknown) => void = () => {};
        mockFix.mockReturnValue(new Promise((resolve) => { arrive = resolve; }));
        mockFeed.mockResolvedValueOnce([{ id: 'a' }, { id: 'far' }]).mockResolvedValueOnce([{ id: 'a' }]);
        const { result } = renderHook(() => useTowingFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(2));
        expect(mockFeed).toHaveBeenNthCalledWith(1, undefined);
        expect(result.current.loading).toBe(false);
        await act(async () => { arrive(coords(25.7, -80.2)); });
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockFeed).toHaveBeenNthCalledWith(2, { lat: 25.7, lng: -80.2, radiusMiles: 100 });
    });

    it('narrows the list to the radius the provider chose for their area', async () => {
        await AsyncStorage.setItem('towing.coverageRadius.v1.u1', '25');
        mockLast.mockResolvedValue(coords(25.7, -80.2));
        const { result } = renderHook(() => useTowingFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockFeed).toHaveBeenCalledWith({ lat: 25.7, lng: -80.2, radiusMiles: 25 });
    });

    it('does not look for a position without the permission', async () => {
        mockPermission.mockResolvedValue({ granted: false });
        const { result } = renderHook(() => useTowingFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockLast).not.toHaveBeenCalled();
        expect(mockFix).not.toHaveBeenCalled();
        expect(mockFeed).toHaveBeenCalledWith(undefined);
    });

    it('reports a failed read', async () => {
        mockFeed.mockRejectedValue(new Error('down'));
        const { result } = renderHook(() => useTowingFeed(true));
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.loading).toBe(false);
    });

    describe('refreshing by itself while the screen is open', () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('asks again every 15 seconds, quietly: no loader and no error banner', async () => {
            const { result } = renderHook(() => useTowingFeed(true));
            await waitFor(() => expect(result.current.items).toHaveLength(1));
            expect(mockFeed).toHaveBeenCalledTimes(1);
            // The next read fails and takes a while: the list stays, with no loader and no failure shown.
            mockFeed.mockReturnValue(new Promise((_, reject) => setTimeout(() => reject(new Error('down')), 1000)));
            await act(async () => { jest.advanceTimersByTime(15000); });
            expect(mockFeed).toHaveBeenCalledTimes(2);
            expect(result.current.loading).toBe(false);
            await act(async () => { jest.advanceTimersByTime(1000); });
            expect(result.current.failed).toBe(false);
            expect(result.current.items).toHaveLength(1);
        });

        it('shows a request that appears between two reads without leaving the screen', async () => {
            const { result } = renderHook(() => useTowingFeed(true));
            await waitFor(() => expect(result.current.items).toHaveLength(1));
            mockFeed.mockResolvedValue([{ id: 'a', assistanceType: 'locksmith' }, { id: 'new', assistanceType: 'locksmith' }]);
            await act(async () => { jest.advanceTimersByTime(15000); });
            await waitFor(() => expect(result.current.items).toHaveLength(2));
        });

        it('stops asking when it is turned off', async () => {
            const { rerender } = renderHook(({ on }: { on: boolean }) => useTowingFeed(on), { initialProps: { on: true } });
            await waitFor(() => expect(mockFeed).toHaveBeenCalledTimes(1));
            rerender({ on: false });
            await act(async () => { jest.advanceTimersByTime(45000); });
            expect(mockFeed).toHaveBeenCalledTimes(1);
        });
    });
});
