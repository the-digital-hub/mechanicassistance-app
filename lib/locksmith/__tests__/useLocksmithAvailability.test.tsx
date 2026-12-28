import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '@/lib/api/types';

import { useLocksmithAvailability } from '../useLocksmithAvailability';

const mockSetPresence = jest.fn();
const mockUpdateUser = jest.fn();
let mockUser: { id: string; locksmithStatus?: string } | null;
let mockLast: unknown;

jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: mockUser, updateUser: (...a: unknown[]) => mockUpdateUser(...a) }) }));
jest.mock('@/context/SocketContext', () => ({ useSocket: () => ({ lastMessage: mockLast }) }));
jest.mock('@/lib/dao/UserDAO', () => ({ userDAO: { setPresence: (...a: unknown[]) => mockSetPresence(...a) } }));

beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { id: 'u1', locksmithStatus: 'offline' };
    mockLast = null;
    mockUpdateUser.mockResolvedValue(undefined);
});

describe('locksmith provider availability', () => {
    it('starts from the account and saves a change under the locksmith role, using what the server applied', async () => {
        mockSetPresence.mockResolvedValue({ status: 'busy', isOnline: true });
        const { result } = renderHook(() => useLocksmithAvailability());
        expect(result.current.status).toBe('offline');
        let failure: unknown = 'unset';
        await act(async () => { failure = await result.current.change('available'); });
        expect(mockSetPresence).toHaveBeenCalledWith('u1', 'available', 'locksmith_manager');
        expect(failure).toBeNull();
        expect(result.current.status).toBe('busy');
        expect(mockUpdateUser).toHaveBeenCalledWith({ locksmithStatus: 'busy' }, false);
    });

    it('reads as offline while the account does not say otherwise', () => {
        mockUser = { id: 'u1' };
        const { result } = renderHook(() => useLocksmithAvailability());
        expect(result.current.status).toBe('offline');
    });

    it('puts the choice back and says why when the role is not held', async () => {
        mockSetPresence.mockRejectedValue(new ApiError(403, 'Forbidden', 'ROLE_NOT_HELD'));
        const { result } = renderHook(() => useLocksmithAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('available'); });
        expect(failure).toBe('role');
        expect(result.current.status).toBe('offline');
        expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('tells a suspended account apart', async () => {
        mockSetPresence.mockRejectedValue(new ApiError(403, 'Forbidden', 'account_suspended'));
        const { result } = renderHook(() => useLocksmithAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('available'); });
        expect(failure).toBe('suspended');
    });

    it('says "failed" for anything else and keeps the previous status', async () => {
        mockSetPresence.mockRejectedValue(new Error('network'));
        mockUser = { id: 'u1', locksmithStatus: 'busy' };
        const { result } = renderHook(() => useLocksmithAvailability());
        let failure: unknown;
        await act(async () => { failure = await result.current.change('available'); });
        expect(failure).toBe('failed');
        expect(result.current.status).toBe('busy');
    });

    it('follows the status another device sets, and ignores the tow provider\'s', () => {
        mockLast = { type: 'locksmith_status', payload: { status: 'available' } };
        const { result, rerender } = renderHook(() => useLocksmithAvailability());
        expect(result.current.status).toBe('available');
        mockLast = { type: 'towing_status', payload: { status: 'busy' } };
        rerender({});
        expect(result.current.status).toBe('available');
    });
});
