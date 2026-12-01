import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { UserProvider, useUser } from '../UserContext';

const mockLang = { language: 'en', handlers: new Set<() => void>() };
const mockGetById = jest.fn();
const mockUpdate = jest.fn();
const mockGetCachedUser = jest.fn();

jest.mock('@/lib/i18n', () => ({
    __esModule: true,
    default: {
        get language() {
            return mockLang.language;
        },
        on: (_event: string, handler: () => void) => mockLang.handlers.add(handler),
        off: (_event: string, handler: () => void) => mockLang.handlers.delete(handler),
    },
}));
jest.mock('@/lib/api/apiClient', () => ({ withTimeout: (p: Promise<unknown>) => p }));
jest.mock('@/lib/auth/session', () => ({
    clearSession: jest.fn().mockResolvedValue(undefined),
    getAccessToken: jest.fn().mockResolvedValue('access'),
    getRefreshToken: jest.fn().mockResolvedValue('refresh'),
    getCachedUser: (...args: unknown[]) => mockGetCachedUser(...args),
    isExpired: jest.fn().mockReturnValue(false),
    migrateLegacyTokenStorage: jest.fn().mockResolvedValue(undefined),
    onSessionExpired: jest.fn().mockReturnValue(() => undefined),
    saveCachedUser: jest.fn().mockResolvedValue(undefined),
    suppressSessionExpiry: jest.fn(),
}));
jest.mock('@/lib/dao/AddressDAO', () => ({ addressDAO: { getByUser: jest.fn().mockResolvedValue([]) } }));
jest.mock('@/lib/dao/UserDAO', () => ({
    userDAO: {
        getById: (...args: unknown[]) => mockGetById(...args),
        update: (...args: unknown[]) => mockUpdate(...args),
        exchangeLegacySession: jest.fn(),
        logout: jest.fn().mockResolvedValue(undefined),
        loginWithFirebase: jest.fn(),
        switchActiveRole: jest.fn(),
    },
}));
jest.mock('@/lib/firebase/auth', () => ({ firebaseSignOut: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/lib/location/backgroundLocationTask', () => ({ stopBackgroundLocation: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/lib/notifications/push', () => ({
    disablePush: jest.fn().mockResolvedValue(undefined),
    forgetPushToken: jest.fn().mockResolvedValue(undefined),
}));

/** The server answers a moment after the cached profile is on screen, as it does over a real network. */
const serverSays = (profile: unknown) =>
    mockGetById.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(profile), 20)));

const wrapper = ({ children }: { children: React.ReactNode }) => <UserProvider>{children}</UserProvider>;

describe('UserProvider keeps the profile language in step with the app', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockLang.language = 'en';
        mockLang.handlers.clear();
        mockGetCachedUser.mockResolvedValue({ id: 'u-1', name: 'Ana' });
        mockUpdate.mockResolvedValue(undefined);
    });

    it('writes the app language after reading the fresh profile, when the profile has none', async () => {
        serverSays({ id: 'u-1', language: null });
        const { result } = renderHook(() => useUser(), { wrapper });
        await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('u-1', { language: 'en' }));
        await waitFor(() => expect(result.current.user?.language).toBe('en'));
    });

    it('writes nothing when the fresh profile already says it', async () => {
        serverSays({ id: 'u-1', language: 'en' });
        const { result } = renderHook(() => useUser(), { wrapper });
        await waitFor(() => expect(result.current.user?.language).toBe('en'));
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('never writes from the cached copy alone (the profile could not be read)', async () => {
        mockGetById.mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(new Error('offline')), 20)));
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { result } = renderHook(() => useUser(), { wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await waitFor(() => expect(warn).toHaveBeenCalled());
        expect(mockUpdate).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it('follows a language the person picks in the app', async () => {
        serverSays({ id: 'u-1', language: 'en' });
        const { result } = renderHook(() => useUser(), { wrapper });
        await waitFor(() => expect(result.current.user?.language).toBe('en'));

        mockLang.language = 'es';
        await act(async () => {
            mockLang.handlers.forEach((h) => h());
        });
        await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('u-1', { language: 'es' }));
        await waitFor(() => expect(result.current.user?.language).toBe('es'));
    });

    it('keeps the old language in the session when the write fails, and does not throw', async () => {
        serverSays({ id: 'u-1', language: 'en' });
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { result } = renderHook(() => useUser(), { wrapper });
        await waitFor(() => expect(result.current.user?.language).toBe('en'));

        mockUpdate.mockRejectedValue(new Error('503'));
        mockLang.language = 'es';
        await act(async () => {
            mockLang.handlers.forEach((h) => h());
        });
        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(result.current.user?.language).toBe('en');
        warn.mockRestore();
    });
});
