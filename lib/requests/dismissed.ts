import { useSyncExternalStore } from 'react';

/**
 * Requests the technician hid with the X on their card ("not now"). Kept in memory only, shared by the dashboard and the Requests tab:
 * closing the app and opening it again brings every one of them back, and "Show" brings them back without waiting for that.
 * Declining a request (with its reason, told to the customer) is a different thing and lives elsewhere.
 */
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const set = (next: Set<string>) => {
    hidden = next;
    listeners.forEach((l) => l());
};

export function dismissRequest(id: string): void {
    if (hidden.has(id)) return;
    set(new Set(hidden).add(id));
}

export function restoreRequest(id: string): void {
    if (!hidden.has(id)) return;
    const next = new Set(hidden);
    next.delete(id);
    set(next);
}

export function restoreAllRequests(): void {
    if (hidden.size === 0) return;
    set(new Set());
}

export function dismissedRequestIds(): ReadonlySet<string> {
    return hidden;
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};

/** The hidden ids (a new set each time they change) and the ways to change them. */
export function useDismissedRequests() {
    const ids = useSyncExternalStore(subscribe, dismissedRequestIds, dismissedRequestIds);
    return { ids, dismiss: dismissRequest, restore: restoreRequest, restoreAll: restoreAllRequests };
}
