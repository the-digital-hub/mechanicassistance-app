import type { EarningsSummary, MechanicEarning } from '@/lib/dao/interfaces';
import { isLocksmithProvider, isTowProvider } from '@/lib/roles/activeRole';

/** Which earnings the wallet shows: the ones from tows, from locksmith jobs, from the technician's jobs, or all of them. */
export type WalletRole = 'towing' | 'locksmith' | 'technician' | 'all';

/** The kinds of work an earning can come from (a role with its own filter). */
export type EarningKind = Exclude<WalletRole, 'all'>;

type RoleHolder = { role?: string | null; towMode?: boolean | null; locksmithMode?: boolean | null; roles?: string[] | null } | null | undefined;

/** The kinds of work the account does, in the order the filter lists them: tow, locksmith, technician. */
export function heldWalletRoles(user: RoleHolder): EarningKind[] {
    const roles = user?.roles ?? [];
    const held: EarningKind[] = [];
    if (roles.includes('towing_manager')) held.push('towing');
    if (roles.includes('locksmith_manager')) held.push('locksmith');
    if (roles.includes('mechanic')) held.push('technician');
    return held;
}

/** The account works in more than one provider role: only then does the wallet have a role to choose. */
export function hasBothProviderRoles(user: RoleHolder): boolean {
    return heldWalletRoles(user).length >= 2;
}

/**
 * The tow mode opens the wallet on its tows and the locksmith mode on its jobs; a technician who has another provider role, on the
 * technician's; anyone else sees everything.
 */
export function defaultWalletRole(user: RoleHolder): WalletRole {
    if (isLocksmithProvider(user)) return 'locksmith';
    if (isTowProvider(user)) return 'towing';
    return hasBothProviderRoles(user) && heldWalletRoles(user).includes('technician') ? 'technician' : 'all';
}

/**
 * What an earning was for, by the request behind it. Null when the request could not be read: nothing is claimed about it, so it only
 * shows under "All", never under a role.
 */
export function earningKind(row: { job?: { assistanceType?: string | null } | null }): EarningKind | null {
    const type = row.job?.assistanceType;
    if (!type) return null;
    return type === 'towing' ? 'towing' : type === 'locksmith' ? 'locksmith' : 'technician';
}

export function filterByWalletRole<T extends { job?: { assistanceType?: string | null } | null }>(rows: T[], role: WalletRole): T[] {
    return role === 'all' ? rows : rows.filter((row) => earningKind(row) === role);
}

const amount = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

/**
 * The all-time totals of a set of earnings, as the server sums them for the whole account: voided ones count for nothing, a `settled` one
 * is already paid out, `pending` and `ready` are on their way. Used for a single role, where the server's totals (of the whole account)
 * do not apply.
 */
export function summarizeEarnings(items: Pick<MechanicEarning, 'netAmount' | 'status' | 'currency'>[], currency = 'usd', payoutsCount = 0): EarningsSummary {
    let total = 0;
    let pending = 0;
    let ready = 0;
    let paid = 0;
    let pendingCount = 0;
    let readyCount = 0;
    for (const item of items) {
        if (item.status === 'void') continue;
        const net = amount(item.netAmount);
        total += net;
        if (item.status === 'pending') { pending += net; pendingCount += 1; }
        else if (item.status === 'ready') { ready += net; readyCount += 1; }
        else if (item.status === 'settled') paid += net;
    }
    return {
        totalEarned: total.toFixed(2),
        pendingNet: pending.toFixed(2),
        pendingCount,
        readyNet: ready.toFixed(2),
        readyCount,
        paidOut: paid.toFixed(2),
        payoutsCount,
        currency: items[0]?.currency ?? currency,
    };
}
