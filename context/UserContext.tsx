import { withTimeout } from '@/lib/api/apiClient';
import {
    clearSession,
    getAccessToken,
    getCachedUser,
    getRefreshToken,
    isExpired,
    migrateLegacyTokenStorage,
    onSessionExpired,
    saveCachedUser,
    suppressSessionExpiry,
} from '@/lib/auth/session';
import { addressDAO } from '@/lib/dao/AddressDAO';
import { userDAO } from '@/lib/dao/UserDAO';
import { AppRole, OpenWork, UserData } from '@/lib/dao/interfaces';
import { firebaseSignOut } from '@/lib/firebase/auth';
import i18next from '@/lib/i18n';
import { syncProfileLanguage } from '@/lib/i18n/profileLanguage';
import { stopBackgroundLocation } from '@/lib/location/backgroundLocationTask';
import { disablePush, forgetPushToken } from '@/lib/notifications/push';
import React, {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

export type { UserData } from '@/lib/dao/interfaces';

interface UserContextType {
    user: UserData | null;
    isLoading: boolean;
    /** Google/Apple sign-in: pass the Firebase ID token. */
    login: (firebaseIdToken: string, phone?: string) => Promise<boolean>;
    /** Adopts a session whose tokens are already stored — the OTP path. */
    adoptSession: (user: UserData) => Promise<void>;
    logout: () => Promise<void>;
    updateUser: (updates: Partial<UserData>, syncToBackend?: boolean) => Promise<void>;
    /**
     * Makes another role the account holds the active one. Rejects with the
     * API error (403 role not held, 409 active jobs) and changes nothing then.
     */
    /** Returns what the role just left still has open, to remind the person. */
    switchRole: (role: AppRole) => Promise<OpenWork | undefined>;
    /**
     * Re-reads the account's addresses from the server into the session user.
     * Call it after any write to an address: ids, `role` and `isServiceBase`
     * are the server's to decide, and a stale id makes the next call 404.
     */
    refreshAddresses: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

/** How long logout waits for the server before signing out locally anyway. */
const LOGOUT_REMOTE_TIMEOUT_MS = 3000;

export function UserProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<UserData | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const bootstrapped = useRef(false);

    // Kept in sync during render so the callbacks below can read the current
    // user without listing it as a dependency. Without this, `updateUser` got a
    // new identity on every `setUser`, and any effect depending on it re-ran and
    // called it again — the "Maximum update depth exceeded" loop that
    // MechanicStatusContext hit on the `mechanic_status` socket event.
    const userRef = useRef<UserData | null>(null);
    userRef.current = user;

    /**
     * Writes the app's language into the profile when it differs, so the emails the server sends come in the language
     * the person uses (the server reads `User.language`; the app used to keep the choice only on the phone). After a
     * sign-in or launch it is given the profile as read from the server, never the cached copy: a cached one without the
     * field would overwrite a language set elsewhere. On a language change the person has just chosen, so the copy we
     * hold is enough. Never throws.
     */
    const syncLanguage = useCallback(async (profile: UserData) => {
        const written = await syncProfileLanguage(profile, i18next.language);
        const current = userRef.current;
        if (!written || !current || current.id !== profile.id) return;
        const next = { ...current, language: written };
        userRef.current = next;
        setUser(next);
        await saveCachedUser(next);
    }, []);

    /**
     * Restores the session on startup.
     *
     * Order matters, and the second step is the one that stops an app update
     * from signing everybody out:
     *
     *   1. Move a token left behind in AsyncStorage into SecureStore.
     *   2. An access token with no refresh token beside it is a session from
     *      before refresh tokens existed. Exchange it for a proper pair rather
     *      than treating it as unusable.
     *   3. An expired access token with a live refresh token only needs a
     *      refresh, which the API client performs on its first request.
     *   4. Otherwise there is no session.
     *
     * This also fixes a real bug in the previous version: with no Firebase
     * session it restored the cached profile *without any token*, so the UI
     * looked signed in while every request quietly 401'd.
     */
    useEffect(() => {
        if (bootstrapped.current) return;
        bootstrapped.current = true;

        let cancelled = false;

        const restore = async () => {
            try {
                await migrateLegacyTokenStorage();

                const [accessToken, refreshToken] = await Promise.all([
                    getAccessToken(),
                    getRefreshToken(),
                ]);

                if (!accessToken && !refreshToken) {
                    await clearSession();
                    if (!cancelled) setUser(null);
                    return;
                }

                if (accessToken && !refreshToken) {
                    // Pre-refresh-token session. One call keeps the user signed in.
                    try {
                        const upgraded = await userDAO.exchangeLegacySession();
                        if (!cancelled) setUser(upgraded);
                    } catch (error) {
                        console.warn('[UserContext] Legacy session could not be upgraded:', error);
                        await clearSession();
                        if (!cancelled) setUser(null);
                    }
                    return;
                }

                // Show the cached profile immediately rather than blocking on the
                // network; a stale name is better than a blank screen.
                const cached = await getCachedUser<UserData>();
                if (cached && !cancelled) setUser(cached);

                // An expired access token is fine as long as a refresh token
                // exists — the API client renews on its first request. With
                // neither usable, there is nothing to restore.
                if ((!accessToken || isExpired(accessToken)) && !refreshToken) {
                    await clearSession();
                    if (!cancelled) setUser(null);
                    return;
                }

                // Then re-read the profile in the background: the cached copy
                // can predate a role added or switched on another device, and
                // the profile's role switch depends on `roles` being current.
                if (cached?.id) void refreshFromServer(cached.id);
            } catch (error) {
                console.error('[UserContext] Session restore failed:', error);
                await clearSession();
                if (!cancelled) setUser(null);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        const refreshFromServer = async (userId: string) => {
            try {
                const fresh = await userDAO.getById(userId);
                // Skip if the user signed out or changed while this was in flight.
                if (!fresh || cancelled || userRef.current?.id !== userId) return;
                const merged = { ...userRef.current, ...fresh };
                userRef.current = merged;
                setUser(merged);
                await saveCachedUser(merged);
                void syncLanguage(merged);
            } catch (error) {
                // The cached profile stays; this is only a refresh.
                console.warn('[UserContext] Background profile refresh failed:', error);
            }
        };

        void restore();

        return () => {
            cancelled = true;
        };
    }, [syncLanguage]);

    // The person picks another language in the app: the profile follows, so the next email speaks it too.
    useEffect(() => {
        const onChange = () => {
            const current = userRef.current;
            if (current) void syncLanguage(current);
        };
        i18next.on('languageChanged', onChange);
        return () => {
            i18next.off('languageChanged', onChange);
        };
    }, [syncLanguage]);

    /**
     * Tears down local state when the API client reports the session is
     * unrecoverable, so the UI cannot keep rendering as though signed in.
     */
    useEffect(
        () =>
            onSessionExpired(() => {
                setUser(null);
                // Too late to unregister (no token left), but the phone must
                // not keep getting this account's pushes after it is gone.
                void forgetPushToken();
            }),
        [],
    );

    /**
     * Re-reads the full profile after a sign-in and merges it over what the login
     * response carried. Login answers with auth-service's own, slimmer copy of the
     * user (no mechanic details, expertise, ASE, availability…), so without this a
     * technician who signs in sees an empty profile until the next app launch — the
     * launch path already does the same re-read (`refreshFromServer`).
     */
    const mergeFullProfile = useCallback(async (userId: string): Promise<void> => {
        try {
            const fresh = await userDAO.getById(userId);
            // Skip if the user signed out or changed while this was in flight.
            if (!fresh || userRef.current?.id !== userId) return;
            const merged = { ...userRef.current, ...fresh };
            userRef.current = merged;
            setUser(merged);
            await saveCachedUser(merged);
            void syncLanguage(merged);
        } catch (error) {
            // The login response stays; this is only a refresh.
            console.warn('[UserContext] Profile refresh after login failed:', error);
        }
    }, [syncLanguage]);

    /** Google/Apple sign-in. Phone sign-in uses `adoptSession` instead. */
    const login = useCallback(async (firebaseIdToken: string, phone?: string): Promise<boolean> => {
        try {
            const userData = await userDAO.loginWithFirebase(firebaseIdToken, phone);
            if (userData) {
                userRef.current = userData;
                setUser(userData);
                await saveCachedUser(userData);
                void mergeFullProfile(userData.id);
                return true;
            }
            return false;
        } catch (error) {
            console.error('Login failed', error);
            return false;
        }
    }, [mergeFullProfile]);

    /**
     * Adopts a session the OTP flow has already established.
     *
     * `lib/auth/otp.ts` stores the tokens while verifying, because they arrive in
     * the same response. This is what puts the user into React state.
     */
    const adoptSession = useCallback(async (userData: UserData): Promise<void> => {
        userRef.current = userData;
        setUser(userData);
        await saveCachedUser(userData);
        void mergeFullProfile(userData.id);
    }, [mergeFullProfile]);

    const logout = useCallback(async () => {
        suppressSessionExpiry(true);
        try {
            // While the tokens still work: stop this phone getting the account's
            // notifications, and revoke the whole rotation family server-side so
            // the refresh token is useless even if copied off the device. Both
            // are best-effort and capped — a slow network or a hung FCM call
            // must never keep the user signed in.
            await withTimeout(
                Promise.allSettled([disablePush(), userDAO.logout(), stopBackgroundLocation()]).then(() => undefined),
                LOGOUT_REMOTE_TIMEOUT_MS,
                undefined,
            );
        } finally {
            await clearSession().catch((error) =>
                console.warn('[UserContext] clearSession failed on logout:', error),
            );
            setUser(null);
            // Not awaited: Google/Firebase sign-out has no timeout either, and
            // our own session is already gone. Errors (already signed out) ignored.
            firebaseSignOut().catch(() => undefined);
            // Late 401s of the revoke call are still ignored for a moment; after that a real expiry notifies again.
            setTimeout(() => suppressSessionExpiry(false), 2000);
        }
    }, []);

    const updateUser = useCallback(async (updates: Partial<UserData>, syncToBackend: boolean = true) => {
        const current = userRef.current;
        if (!current) return;

        // A no-op update used to still produce a brand-new user object and
        // re-render every consumer. Server echoes of the state we already hold
        // are common (mechanic_status), so bail out instead.
        const keys = Object.keys(updates) as (keyof UserData)[];
        const unchanged =
            !syncToBackend && keys.length > 0 && keys.every((key) => current[key] === updates[key]);
        if (unchanged) return;

        try {
            if (syncToBackend) {
                await userDAO.update(current.id, updates);
            }
            const newUser = { ...userRef.current!, ...updates };
            userRef.current = newUser;
            setUser(newUser);
            await saveCachedUser(newUser);
        } catch (error) {
            // Rethrow: swallowing this left the UI reporting success while the
            // local state kept the old values (e.g. a picked profile photo that
            // never reached the backend). Callers must handle the failure.
            console.error('Failed to update user', error);
            throw error;
        }
    }, []);

    /**
     * Switches the active role.
     *
     * The backend revokes every session of the account and returns a new pair,
     * which the DAO stores; the profile is then re-read so role-dependent data
     * (mechanic details, addresses) matches. SocketContext reconnects on the
     * role change, so realtime-gateway moves the socket to the right rooms.
     */
    const switchRole = useCallback(async (role: AppRole): Promise<OpenWork | undefined> => {
        const current = userRef.current;
        if (!current) return undefined;

        const result = await userDAO.switchActiveRole(role);
        const fresh = await userDAO.getById(current.id).catch(() => null);

        const next: UserData = {
            ...current,
            ...(fresh ?? {}),
            role: result.primaryRole,
            roles: result.roles,
            permissions: result.permissions,
        };
        userRef.current = next;
        setUser(next);
        await saveCachedUser(next);
        return result.openWork;
    }, []);

    const refreshAddresses = useCallback(async (): Promise<void> => {
        const current = userRef.current;
        if (!current) return;
        const addresses = await addressDAO.getByUser(current.id);
        await updateUser({ addresses }, false);
    }, [updateUser]);

    const value = useMemo(
        () => ({ user, isLoading, login, adoptSession, logout, updateUser, switchRole, refreshAddresses }),
        [user, isLoading, login, adoptSession, logout, updateUser, switchRole, refreshAddresses],
    );

    return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
    const context = useContext(UserContext);
    if (context === undefined) {
        throw new Error('useUser must be used within a UserProvider');
    }
    return context;
}
