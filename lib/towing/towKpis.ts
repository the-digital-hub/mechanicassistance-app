import type { MechanicEarning } from '@/lib/dao/interfaces';

/**
 * The earnings of the account that belong to tows. The same person may also work as a technician, and the earnings list is of the whole
 * account, so only the rows of a tow request count here (the request ids come from the provider's tow appointments).
 */
export function towEarnings<T extends Pick<MechanicEarning, 'assistanceRequestId'>>(items: readonly T[], towIds: ReadonlySet<string>): T[] {
    return items.filter((e) => towIds.has(e.assistanceRequestId));
}
