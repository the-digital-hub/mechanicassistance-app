import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useLocksmithFeed } from '../useLocksmithFeed';

const mockFeed = jest.fn();
const mockById = jest.fn();
const mockOffers = jest.fn();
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
jest.mock('@/lib/dao/AssistanceDAO', () => ({
    assistanceDAO: { getLocksmithFeed: (...a: unknown[]) => mockFeed(...a), getById: (...a: unknown[]) => mockById(...a), getOffers: (...a: unknown[]) => mockOffers(...a) },
}));

const coords = (lat: number, lng: number) => ({ coords: { latitude: lat, longitude: lng } });
const DETAILS = { situation: 'locked_inside', lifeRiskDetected: true };

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockFeed.mockResolvedValue([{ id: 'a', assistanceType: 'locksmith' }]);
    mockById.mockResolvedValue({ id: 'a', locksmithDetails: DETAILS });
    mockOffers.mockResolvedValue([]);
    mockPermission.mockResolvedValue({ granted: true });
    mockLast.mockResolvedValue(null);
    mockFix.mockResolvedValue(null);
});

describe('useLocksmithFeed', () => {
    it('asks for the list with the last known position and the reach, without waiting for a fresh fix', async () => {
        mockLast.mockResolvedValue(coords(25.7, -80.2));
        mockFix.mockReturnValue(new Promise(() => {}));
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockFeed).toHaveBeenCalledTimes(1);
        expect(mockFeed).toHaveBeenCalledWith({ lat: 25.7, lng: -80.2, radiusMiles: 100 });
        expect(result.current.loading).toBe(false);
    });

    it('fills in what happened from each request, since the list rows do not carry it', async () => {
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        await waitFor(() => expect(result.current.items[0].locksmithDetails).toEqual(DETAILS));
        expect(mockById).toHaveBeenCalledWith('a');
    });

    it('does not ask again about a request it already learned, on the next read', async () => {
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.items[0]?.locksmithDetails).toEqual(DETAILS));
        await result.current.reload();
        await waitFor(() => expect(mockFeed).toHaveBeenCalledTimes(2));
        expect(mockById).toHaveBeenCalledTimes(1);
        expect(result.current.items[0].locksmithDetails).toEqual(DETAILS);
    });

    it('does not ask for the rows that already come with them', async () => {
        mockFeed.mockResolvedValue([{ id: 'b', assistanceType: 'locksmith', locksmithDetails: DETAILS }]);
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        expect(mockById).not.toHaveBeenCalled();
    });

    it('shows a request without them when it cannot be read, and the list still stands', async () => {
        mockById.mockRejectedValue(new Error('forbidden'));
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.items).toHaveLength(1));
        await waitFor(() => expect(mockById).toHaveBeenCalled());
        expect(result.current.items[0].locksmithDetails).toBeUndefined();
        expect(result.current.failed).toBe(false);
    });

    it('says when the list could not be read', async () => {
        mockFeed.mockRejectedValue(new Error('boom'));
        const { result } = renderHook(() => useLocksmithFeed(true));
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.loading).toBe(false);
    });

    describe('the provider\'s own quotes', () => {
        const MINE = { id: 'o1', mechanicId: 'u1', price: '85.00', eta: '20 min', status: 'submitted', createdAt: '2026-12-16T10:00:00Z' };

        it('marks a request with the quote this provider sent, which the list does not carry', async () => {
            mockOffers.mockResolvedValue([MINE, { id: 'o2', mechanicId: 'someone-else', price: '60.00', status: 'submitted' }]);
            const { result } = renderHook(() => useLocksmithFeed(true));
            await waitFor(() => expect(result.current.items[0]?.myQuote?.price).toBe('85.00'));
            expect(result.current.items[0].myQuote).toMatchObject({ status: 'submitted', eta: '20 min' });
            expect(mockOffers).toHaveBeenCalledWith('a');
        });

        it('leaves a request without a quote as it is when none of the offers is theirs', async () => {
            mockOffers.mockResolvedValue([{ id: 'o2', mechanicId: 'someone-else', price: '60.00', status: 'submitted' }]);
            const { result } = renderHook(() => useLocksmithFeed(true));
            await waitFor(() => expect(mockOffers).toHaveBeenCalled());
            await waitFor(() => expect(result.current.items[0]?.locksmithDetails).toEqual(DETAILS));
            expect(result.current.items[0].myQuote ?? null).toBeNull();
        });

        it('keeps the request when its offers cannot be read', async () => {
            mockOffers.mockRejectedValue(new Error('forbidden'));
            const { result } = renderHook(() => useLocksmithFeed(true));
            await waitFor(() => expect(result.current.items[0]?.locksmithDetails).toEqual(DETAILS));
            expect(result.current.items).toHaveLength(1);
            expect(result.current.failed).toBe(false);
        });

        it('keeps the quote already known on the next read, without blinking it away', async () => {
            mockOffers.mockResolvedValue([MINE]);
            const { result } = renderHook(() => useLocksmithFeed(true));
            await waitFor(() => expect(result.current.items[0]?.myQuote?.price).toBe('85.00'));
            mockOffers.mockReturnValue(new Promise(() => {}));
            await result.current.reload();
            await waitFor(() => expect(mockFeed).toHaveBeenCalledTimes(2));
            expect(result.current.items[0].myQuote?.price).toBe('85.00');
        });
    });

    it('does not read anything while it is off', async () => {
        renderHook(() => useLocksmithFeed(false));
        await new Promise((r) => setTimeout(r, 20));
        expect(mockFeed).not.toHaveBeenCalled();
    });

    describe('refreshing by itself while the screen is open', () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('asks again every 15 seconds, quietly: no loader and no error banner', async () => {
            const { result } = renderHook(() => useLocksmithFeed(true));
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
            const { result } = renderHook(() => useLocksmithFeed(true));
            await waitFor(() => expect(result.current.items).toHaveLength(1));
            mockFeed.mockResolvedValue([{ id: 'a', assistanceType: 'locksmith' }, { id: 'new', assistanceType: 'locksmith' }]);
            await act(async () => { jest.advanceTimersByTime(15000); });
            await waitFor(() => expect(result.current.items).toHaveLength(2));
        });

        it('stops asking when it is turned off', async () => {
            const { rerender } = renderHook(({ on }: { on: boolean }) => useLocksmithFeed(on), { initialProps: { on: true } });
            await waitFor(() => expect(mockFeed).toHaveBeenCalledTimes(1));
            rerender({ on: false });
            await act(async () => { jest.advanceTimersByTime(45000); });
            expect(mockFeed).toHaveBeenCalledTimes(1);
        });
    });
});
