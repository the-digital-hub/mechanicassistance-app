import { partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { useEffect, useState } from 'react';

export interface ApprovedExtra { label: string; price: number }

/** The extras added up, in dollars. */
export function extrasSum(items: readonly ApprovedExtra[]): number {
    return items.reduce((sum, x) => sum + (Number.isFinite(Number(x.price)) ? Number(x.price) : 0), 0);
}

/**
 * Resolved extras by appointment id, shared by every card: the list re-renders on every focus, and a finished job's extras do not change,
 * so without this each refresh would ask the backend once per card (same idea as `useAppointmentMechanic`). Failures are not cached.
 */
const cache = new Map<string, ApprovedExtra[]>();
const inFlight = new Map<string, Promise<ApprovedExtra[] | null>>();

function load(appointmentId: string): Promise<ApprovedExtra[] | null> {
    const pending = inFlight.get(appointmentId);
    if (pending) return pending;
    const p = partsRequestDAO
        .getCurrent(appointmentId)
        .then((request) => {
            // Only what a locksmith added on site and the owner approved: no store, and the owner said yes. `getCurrent` is the latest request.
            const approved = request && request.status === 'approved' && (request.kind === 'extras' || !request.store);
            const items = approved ? request.parts.map((p) => ({ label: p.label, price: p.price })) : [];
            cache.set(appointmentId, items);
            return items;
        })
        .catch(() => null)
        .finally(() => inFlight.delete(appointmentId));
    inFlight.set(appointmentId, p);
    return p;
}

/** The extras the owner approved on a finished locksmith job, to list on its card. Empty until they arrive, and when there are none. */
export function useApprovedExtras(appointmentId: string | undefined, enabled: boolean): ApprovedExtra[] {
    const [items, setItems] = useState<ApprovedExtra[]>(() => (appointmentId ? cache.get(appointmentId) ?? [] : []));

    useEffect(() => {
        if (!enabled || !appointmentId) return;
        const cached = cache.get(appointmentId);
        if (cached) {
            setItems(cached);
            return;
        }
        let alive = true;
        void load(appointmentId).then((result) => { if (alive && result) setItems(result); });
        return () => { alive = false; };
    }, [appointmentId, enabled]);

    return enabled ? items : [];
}
