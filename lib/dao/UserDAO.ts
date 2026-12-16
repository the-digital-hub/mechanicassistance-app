import { apiClient } from '../api/apiClient';
import {
    clearSignupToken as clearStoredSignupToken,
    getRefreshToken,
    saveCachedUser,
    saveTokens,
} from '../auth/session';
import {
    AddableRole,
    AppRole,
    AvailabilityPayload,
    IUserDAO,
    MechanicStatus,
    PublicUserProfile,
    RoleChangeResult,
    UserData,
} from './interfaces';
import type { ActiveRole } from '../roles/activeRole';
import { deviceTimeZone } from './VideoCallDAO';

export class UserDAO implements IUserDAO {
    async getAll(): Promise<UserData[]> {
        return apiClient.get('/api/users');
    }

    async getById(id: string): Promise<UserData | null> {
        return apiClient.get(`/api/users/${id}`);
    }

    /**
     * Name, surname, avatar and role for any user.
     *
     * `getById` is restricted to your own account server-side — it returns
     * addresses, vehicles and identity verification. Use this to render someone
     * else, such as the other participant in a chat.
     */
    async getPublicProfile(id: string): Promise<PublicUserProfile | null> {
        return apiClient.get(`/api/users/${id}/public`);
    }

    /**
     * Firebase-authenticated login, now used only by Google and Apple sign-in.
     *
     * Phone sign-in goes through our own OTP (`lib/auth/otp.ts`); this route
     * stays for the social providers until they are migrated off Firebase too.
     */
    async loginWithFirebase(firebaseIdToken: string, phone?: string): Promise<UserData | null> {
        const result = await apiClient.post<{
            accessToken: string;
            refreshToken?: string;
            user: UserData;
        }>('/api/auth/login', { idToken: firebaseIdToken, phone });

        if (result.accessToken) {
            await saveTokens({
                accessToken: result.accessToken,
                // The backend always sends one now; the fallback only matters
                // against an older deployment.
                refreshToken: result.refreshToken ?? '',
            });
            if (result.user) await saveCachedUser(result.user);
            // A real session supersedes any leftover signup token.
            await this.clearSignupToken();
        }

        return result.user ?? null;
    }

    /**
     * Email + password sign-in against auth-service.
     *
     * Only accounts an operator provisioned with a password can use it; anyone
     * who signed up by phone has none and gets the same 401 as a wrong password.
     */
    async loginWithPassword(email: string, password: string): Promise<UserData | null> {
        const result = await apiClient.post<{
            accessToken: string;
            refreshToken: string;
            user: UserData;
        }>('/api/auth/login/password', { email, password });

        if (result.accessToken) {
            await saveTokens({
                accessToken: result.accessToken,
                refreshToken: result.refreshToken,
            });
            if (result.user) await saveCachedUser(result.user);
            await this.clearSignupToken();
        }

        return result.user ?? null;
    }

    /**
     * Asks auth-service to email a password-reset link.
     *
     * The backend answers 200 whether or not the email belongs to an account,
     * so a success only means the request was accepted.
     */
    async requestPasswordReset(email: string): Promise<void> {
        await apiClient.post('/api/auth/password/forgot', {
            email: email.trim().toLowerCase(),
        });
    }

    /**
     * Changes the password of the signed-in account, proving the current one first
     * (`POST /auth/password/change`). Accounts created by phone have no password yet: those use `setPassword`.
     */
    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
        await apiClient.post('/api/auth/password/change', { currentPassword, newPassword });
    }

    /** First password of an account that never had one (`POST /auth/password/set`); 409 if it already has one. */
    async setPassword(newPassword: string): Promise<void> {
        await apiClient.post('/api/auth/password/set', { newPassword });
    }

    /**
     * Trades a pre-refresh-token session for a current one.
     *
     * Older builds stored a single long-lived access token and nothing else.
     * Called once at startup when that is what we find, so updating the app does
     * not sign the user out.
     */
    async exchangeLegacySession(): Promise<UserData | null> {
        const result = await apiClient.post<{
            accessToken: string;
            refreshToken: string;
            user: UserData;
        }>('/api/auth/session/exchange', {});

        await saveTokens({
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
        });
        if (result.user) await saveCachedUser(result.user);

        return result.user ?? null;
    }

    /**
     * Trades the signup-scoped token for a real session, right after the account
     * is created.
     *
     * The wizard runs on a scoped token because the account does not exist yet;
     * this is the handover at the end. Sent as the Bearer, which apiClient
     * already attaches from the stored signup token.
     */
    async startSessionFromSignup(): Promise<UserData | null> {
        const result = await apiClient.post<{
            accessToken: string;
            refreshToken: string;
            user: UserData;
        }>('/api/auth/session/from-signup', {});

        await saveTokens({
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
        });
        if (result.user) await saveCachedUser(result.user);
        await this.clearSignupToken();

        return result.user ?? null;
    }

    /**
     * Ends the session server-side, revoking the whole rotation family.
     *
     * Does NOT clear local storage: the caller does that once every request
     * that still needs the access token (push unregistration) has finished.
     */
    async logout(): Promise<void> {
        const refreshToken = await getRefreshToken();

        if (refreshToken) {
            // A failure here must not strand the client with local state it
            // cannot clear, so the outcome is deliberately ignored.
            await apiClient
                .post('/api/auth/logout', { refreshToken })
                .catch(() => undefined);
        }
    }

    /**
     * Deletes the signed-in account (`DELETE /api/users/me`, backend 26-nov): personal data is deleted and the account is anonymised, what
     * the law or the other party needs stays. 409 `ACCOUNT_DELETION_BLOCKED` with the reasons when something open stops it, 503 when it
     * could not be checked (nothing deleted). Does NOT clear local storage: the caller signs out afterwards.
     */
    async deleteAccount(): Promise<void> {
        await apiClient.delete('/api/users/me');
    }

    async clearSignupToken(): Promise<void> {
        await clearStoredSignupToken();
    }

    async checkEmailExists(email: string): Promise<boolean> {
        const result = await apiClient.get<{ exists: boolean }>(`/api/users/check-email/${encodeURIComponent(email)}`);
        return result.exists;
    }

    async register(setupProgress: Record<string, unknown>): Promise<unknown> {
        const payload = this.buildRegistrationPayload(setupProgress);
        const result = await apiClient.post('/api/users', payload);
        // The scoped token is NOT cleared here: startSessionFromSignup() still
        // has to send it as the Bearer to trade it for a real session. It is
        // cleared there, once the handover has succeeded.
        return result;
    }

    /**
     * Adds a role to the signed-in account, with the data the wizard collected.
     *
     * The add-role variant of `register`: the phone already had an account, so
     * the wizard ran on that account's session instead of a signup token. Same
     * payload as account creation minus the phone, which cannot change here.
     * The new role becomes the active one, the account's other sessions are
     * revoked, and the pair that comes back replaces the stored one.
     */
    async addOwnRole(setupProgress: Record<string, unknown>): Promise<RoleChangeResult> {
        const { phone: _phone, firebaseUid: _firebaseUid, ...payload } =
            this.buildRegistrationPayload(setupProgress);
        // Towing / locksmith run the mechanic wizard; the role sent is the real one.
        // (Read inline: lib/setup-add-role imports this DAO.)
        const targetRole = (setupProgress.addRole as { targetRole?: AddableRole } | undefined)?.targetRole;
        if (targetRole) payload.role = targetRole;
        const result = await apiClient.post<RoleChangeResult>('/api/roles/self/add-role', payload);
        await this.storeRoleChangeSession(result);
        return result;
    }

    /**
     * Makes another role the account holds the active one.
     *
     * 403: the account does not hold that role. 409
     * `ROLE_SWITCH_BLOCKED_BY_ACTIVE_JOB`: leaving mechanic while a service is
     * under way (`error.details` names it). Neither changes anything.
     */
    async switchActiveRole(role: ActiveRole): Promise<RoleChangeResult> {
        const result = await apiClient.post<RoleChangeResult>('/api/roles/self/active-role', { role });
        await this.storeRoleChangeSession(result);
        return result;
    }

    /** A role change revokes the old tokens server-side; keep the new pair. */
    private async storeRoleChangeSession(result: RoleChangeResult): Promise<void> {
        if (!result.session) return;
        await saveTokens({
            accessToken: result.session.accessToken,
            refreshToken: result.session.refreshToken,
        });
    }

    /**
     * Transforms raw setup progress (keyed by step) into the flat
     * CreateUserDto shape the backend expects.
     *
     * Setup progress shape:
     *   { phone, otp, role, basicInfo, address, vehicles, identity,
     *     credentials, dealerInfo, expertise, availability, legalDocuments,
     *     lastStep }
     *
     * Backend CreateUserDto expects top-level fields:
     *   { name, surname, email, phone, dob, profileImage, role, firebaseUid,
     *     addresses, vehicles, dealerInfo, expertise, credentials, availability,
     *     legalDocuments, identity }
     */
    private buildRegistrationPayload(progress: Record<string, unknown>): Record<string, unknown> {
        const basicInfo = (progress.basicInfo ?? {}) as Record<string, unknown>;
        const phoneData = (progress.phone ?? {}) as Record<string, unknown>;
        const otpData = (progress.otp ?? {}) as Record<string, unknown>;
        const roleData = (progress.role ?? {}) as Record<string, unknown>;
        const addressData = progress.address as Record<string, unknown> | undefined;
        const vehiclesData = progress.vehicles as Record<string, unknown>[] | undefined;
        const hasAddressData = (a?: Record<string, unknown>) =>
            !!a && (!!a.street || !!a.city);

        const payload: Record<string, unknown> = {
            // Flat top-level fields extracted from basicInfo
            name: basicInfo.name,
            surname: basicInfo.surname,
            email: basicInfo.email,
            dob: basicInfo.dob,
            profileImage: basicInfo.profileImage,

            // Phone as a plain string (backend expects string, not object)
            phone: phoneData.phoneNumber,

            // Role as a plain string
            role: roleData.role,

            // Firebase UID from OTP step
            firebaseUid: otpData.firebaseUid,
        };

        // Nested objects — pass through as the backend expects Record<string, any>
        // Address: send home and/or work as an array, only including blocks that
        // were actually filled in (so a single completed block sends just one entry).
        if (addressData) {
            const home = addressData.home as Record<string, unknown> | undefined;
            const work = addressData.work as Record<string, unknown> | undefined;
            const addresses: Record<string, unknown>[] = [];
            if (hasAddressData(home)) addresses.push({ ...home, type: 'home' });
            if (hasAddressData(work)) addresses.push({ ...work, type: 'work' });
            const other = addressData.other as Record<string, unknown> | undefined;
            if (hasAddressData(other)) {
                const label = typeof addressData.otherLabel === 'string' ? addressData.otherLabel.trim() : '';
                addresses.push({ ...other, type: 'other', label: label || null });
            }
            if (addresses.length > 0) payload.addresses = addresses;
        }
        if (progress.dealerInfo) payload.dealerInfo = progress.dealerInfo;
        if (progress.expertise) payload.expertise = progress.expertise;
        // ASE is optional: send credentials only when the step was actually
        // completed. A skipped step sends nothing, and the backend leaves the
        // mechanic at aseStatus "pending" so the profile keeps prompting.
        const credentialsData = progress.credentials as Record<string, unknown> | undefined;
        if (credentialsData?.validated && credentialsData.aseId) {
            payload.credentials = { aseId: credentialsData.aseId };
        }
        // The week's times are local to the mechanic: say which zone they are in.
        if (progress.availability) payload.availability = { ...progress.availability, timezone: deviceTimeZone() };

        // Vehicles: strip client-generated `id` — Prisma generates UUIDs server-side
        if (vehiclesData && Array.isArray(vehiclesData) && vehiclesData.length > 0) {
            payload.vehicles = vehiclesData.map(({ id: _clientId, ...vehicleFields }) => vehicleFields);
        }

        // Legal documents (mechanic liability insurance + business licence).
        // The step is skippable, so an empty array is the common case and is
        // omitted rather than sent — same criterion as `credentials`. The files
        // are already in media-service; these are just the pointers.
        const legalDocuments = progress.legalDocuments as
            | Record<string, unknown>[]
            | undefined;
        if (Array.isArray(legalDocuments) && legalDocuments.length > 0) {
            payload.legalDocuments = legalDocuments
                .filter((doc) => doc?.type && doc?.fileKey && doc?.fileUrl)
                .map(({ type, fileKey, fileUrl, originalName, mimeType, sizeBytes }) => ({
                    type,
                    fileKey,
                    fileUrl,
                    ...(originalName !== undefined && { originalName }),
                    ...(mimeType !== undefined && { mimeType }),
                    ...(sizeBytes !== undefined && { sizeBytes }),
                }));
        }

        // Identity verification: links the account to the Didit verification
        // started on the identity step. Absent when that step was skipped —
        // "verify later" is allowed for both roles and the account is created
        // unverified. What stays closed until Didit approves is the mechanic's
        // offer on a request, which appointments-service enforces.
        // A verification pre-filled by the add-role wizard is already linked to
        // the account, so it is not sent again.
        const identityData = progress.identity as Record<string, unknown> | undefined;
        if (identityData?.verificationId && !identityData.prefilled) {
            payload.verificationId = identityData.verificationId;
        }

        return payload;
    }

    async update(id: string, updates: Partial<UserData>): Promise<void> {
        return apiClient.patch(`/api/users/${id}`, updates);
    }

    /**
     * Replaces the mechanic's whole week and service radius — the same
     * `availability` block signup sends. Days left out are deleted server-side.
     */
    async updateAvailability(id: string, availability: AvailabilityPayload): Promise<void> {
        return apiClient.patch(`/api/users/${id}`, { availability: { ...availability, timezone: deviceTimeZone() } });
    }

    /**
     * Sets the mechanic's live status. Separate from `update` because the
     * backend owns the outcome: losing every socket forces offline and an
     * active job forces busy, so the applied status can differ from the one
     * sent. Use what comes back, not what was requested.
     */
    async setPresence(
        id: string,
        status: MechanicStatus,
        role?: 'mechanic' | 'towing_manager' | 'locksmith_manager',
    ): Promise<{ status: MechanicStatus; isOnline: boolean }> {
        // `role` is sent only for the tow and locksmith providers: without it the call is exactly the technician's, so the existing app does not change.
        return apiClient.patch(`/api/users/${id}/presence`, role ? { status, role } : { status });
    }

    /**
     * Records where the device is now, as the account's last known position.
     * Sent on every app entry (cold start and return from background) by
     * `useLocationRevalidation`, for both roles.
     */
    async updateLastLocation(
        id: string,
        position: { lat: number; lng: number; accuracyM?: number },
    ): Promise<{ lastLat: number; lastLng: number; lastLocationAt: string }> {
        return apiClient.patch(`/api/users/${id}/location`, position);
    }
}

export const userDAO = new UserDAO();
