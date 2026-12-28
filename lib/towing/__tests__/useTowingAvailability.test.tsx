import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '@/lib/api/types';

import { useTowingAvailability } from '../useTowingAvailability';

const mockSetPresence = jest.fn();
const mockUpdateUser = jest.fn();
let mockUser: { id: string; towingStatus?: string } | null;
let mockLast: unknown;

jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: mockUser, updateUser: (...a: unknown[]) => mockUpdateUser(...a) }) }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: mockLast }) }));
jest.mock('@/lib/dao/UserDAO', () => ({ userDAO: { setPresence: (...a: unknown[]) => mockSetPresence(...a) } }));

beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { id: 'u1', towingStatus: 'offline' };
    mockLast = null;
    mockUpdateUser.mockResolvedValue(undefined);
});

describe('tow provider availability', () => {
    it('starts from the account and saves a change under the towing role, using what the server applied', async () => {
        mockSetPresence.mockResolvedValue({ status: 'busy', isOnline: true });
        const { result } = renderHook(() => useTowingAvailability());
        expect(result.current.status).toBe('offline');
        let failure: unknown = 'unset';
        await act(async () => { failure = await result.current.change('available'); });
        expect(mockSetPresence).toHaveBeenCalledWith('u1', 'available', 'towing_manager');
        expect(failure).toBeNull();
        expect(result.current.status).toBe('busy');
        expect(mockUpdateUser).toHaveBeenCalledWith({ towingStatus: 'busy' }, false);
    });

    it('puts the choice back and says why when the role is not held', async () => {
        mockSetPresence.mockRejectedValue(new ApiError(403, 'Forbidden', 'ROLE_NOT_HELD'));
        const { result } = renderHook(() => useTowingAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('available'); });
        expect(failure).toBe('role');
        expect(result.current.status).toBe('offline');
    });

    it('tells a suspended account apart', async () => {
        mockSetPresence.mockRejectedValue(new ApiError(403, 'Forbidden', 'account_suspended'));
        const { result } = renderHook(() => useTowingAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('available'); });
        expect(failure).toBe('suspended');
    });

    it('treats any other error as a plain failure and follows towing_status from another device', async () => {
        mockSetPresence.mockRejectedValue(new Error('boom'));
        const { result, rerender } = renderHook(() => useTowingAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('busy'); });
        expect(failure).toBe('failed');
        mockLast = { type: 'towing_status', payload: { status: 'available' } };
        rerender({});
        expect(result.current.status).toBe('available');
    });
});
