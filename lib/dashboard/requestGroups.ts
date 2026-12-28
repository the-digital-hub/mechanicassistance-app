/**
 * The owner's open requests, grouped by where they stand: what is happening now first, then what is coming, then what waits for answers.
 * Drives the filter tabs and the group headers of the dashboard's request list.
 */
export type RequestGroup = 'ongoing' | 'upcoming' | 'quotes' | 'searching';

/** Display order: the most pressing first. */
export const REQUEST_GROUP_ORDER: readonly RequestGroup[] = ['ongoing', 'upcoming', 'quotes', 'searching'];

export function requestGroupOf(r: { status: string; type?: string | null }): RequestGroup {
    if (r.status === 'started' || r.status === 'in_progress' || r.status === 'awaiting_confirmation' || r.status === 'disputed') return 'ongoing';
    if (r.status === 'accepted') return 'upcoming';
    // pending / offered: a scheduled one collects quotes, any other is looking for a provider.
    return r.type === 'scheduled' ? 'quotes' : 'searching';
}

/** The requests split by group, in display order, empty groups left out. */
export function groupRequests<T extends { status: string; type?: string | null }>(list: readonly T[]): { group: RequestGroup; items: T[] }[] {
    return REQUEST_GROUP_ORDER
        .map((group) => ({ group, items: list.filter((r) => requestGroupOf(r) === group) }))
        .filter((g) => g.items.length > 0);
}
