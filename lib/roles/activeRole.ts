import type { AppRole } from '@/lib/dao/interfaces';

/**
 * The role the account is running as. Technician and owner are what the app always had; `towing_manager` is the tow provider (MA-714), who
 * can run as that role once the backend lets the account switch to it (flag `ROLE_SWITCH`).
 */
export type ActiveRole = 'user' | 'mechanic' | 'towing_manager';

type RoleHolder = { role?: string | null; towMode?: boolean | null } | null | undefined;

/** The account is using the app as a tow provider (its real active role, or the local tow mode): its tabs are the tow dashboard and the tow jobs. */
export const isTowProvider = (user?: RoleHolder): boolean => user?.role === 'towing_manager' || user?.towMode === true;

/** The provider side of a job: the technician or the tow provider (the person who does the work, not the one who asked for it). */
export const isProviderRole = (role?: string | null): boolean => role === 'mechanic' || role === 'towing_manager';

/**
 * The two roles most of the app knows (addresses, notifications, push routing): the tow provider is a provider like the technician, so it
 * reads as `mechanic` there. Anything that must tell them apart asks `isTowProvider` first.
 */
export function asAppRole(role: ActiveRole): AppRole;
export function asAppRole(role: ActiveRole | null | undefined): AppRole | undefined;
export function asAppRole(role: ActiveRole | null | undefined): AppRole | undefined {
    return role === 'towing_manager' ? 'mechanic' : role ?? undefined;
}

/** The person who does the work in this session: a technician or a tow provider (by role or by the local tow mode). */
export const isProviderUser = (user?: RoleHolder): boolean => isProviderRole(user?.role) || isTowProvider(user);
