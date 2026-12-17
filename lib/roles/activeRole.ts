import type { AppRole } from '@/lib/dao/interfaces';

/**
 * The role the account is running as. Technician and owner are what the app always had; `towing_manager` is the tow provider (MA-714), who
 * can run as that role once the backend lets the account switch to it (flag `ROLE_SWITCH`). `locksmith_manager` is the locksmith provider,
 * which today only runs as a local mode of the account (`locksmithMode`), the same way the tow provider does.
 */
export type ActiveRole = 'user' | 'mechanic' | 'towing_manager' | 'locksmith_manager';

type RoleHolder = { role?: string | null; towMode?: boolean | null; locksmithMode?: boolean | null } | null | undefined;

/** The account is using the app as a tow provider (its real active role, or the local tow mode): its tabs are the tow dashboard and the tow jobs. */
export const isTowProvider = (user?: RoleHolder): boolean => user?.role === 'towing_manager' || user?.towMode === true;

/**
 * The account is using the app as a locksmith provider (its real active role, or the local locksmith mode, which survives closing the app):
 * its tabs are the locksmith ones. The tow mode and this one never run together: entering one leaves the other.
 */
export const isLocksmithProvider = (user?: RoleHolder): boolean => user?.role === 'locksmith_manager' || user?.locksmithMode === true;

/** The provider side of a job: the technician, the tow provider or the locksmith (the person who does the work, not the one who asked for it). */
export const isProviderRole = (role?: string | null): boolean => role === 'mechanic' || role === 'towing_manager' || role === 'locksmith_manager';

/**
 * The two roles most of the app knows (addresses, notifications, push routing): the tow provider and the locksmith are providers like the
 * technician, so they read as `mechanic` there. Anything that must tell them apart asks `isTowProvider` / `isLocksmithProvider` first.
 */
export function asAppRole(role: ActiveRole): AppRole;
export function asAppRole(role: ActiveRole | null | undefined): AppRole | undefined;
export function asAppRole(role: ActiveRole | null | undefined): AppRole | undefined {
    return role === 'towing_manager' || role === 'locksmith_manager' ? 'mechanic' : role ?? undefined;
}

/** The person who does the work in this session: a technician, a tow provider or a locksmith (by role or by the local mode). */
export const isProviderUser = (user?: RoleHolder): boolean => isProviderRole(user?.role) || isTowProvider(user) || isLocksmithProvider(user);

/**
 * The side a push is read from: a provider reads as `mechanic`, also in the local tow and locksmith modes (the account's own role is still `user`
 * there). Without this a new-request push, which is for the provider side, was dropped as "meant for the other role".
 */
export function pushViewerRole(user?: RoleHolder): AppRole {
    return isProviderUser(user) ? 'mechanic' : 'user';
}
