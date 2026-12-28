import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { AssistanceOfferSummary } from '@/lib/dao/interfaces';
import { providerCompanyName } from '@/lib/reviews/providerCompany';
import { useEffect, useState } from 'react';

export type AppointmentMechanic = AssistanceOfferSummary['mechanic'];

/**
 * Resolved summaries by request id, shared by every card. A mechanic's name and
 * rating barely move within a session, and the list re-renders on every focus —
 * without this each refresh would re-ask the backend once per card.
 * Failures are not cached, so the next mount tries again.
 */
const cache = new Map<string, AssistanceOfferSummary>();
const inFlight = new Map<string, Promise<AssistanceOfferSummary | null>>();

function load(requestId: string): Promise<AssistanceOfferSummary | null> {
    const pending = inFlight.get(requestId);
    if (pending) return pending;
    const p = assistanceDAO
        .getOfferSummary(requestId)
        .then((s) => {
            cache.set(requestId, s);
            return s;
        })
        .catch((err) => {
            // The card simply shows no technician row; keep the reason visible in logs.
            console.warn(`[useAppointmentMechanic] offer summary for ${requestId} failed`, err);
            return null;
        })
        .finally(() => inFlight.delete(requestId));
    inFlight.set(requestId, p);
    return p;
}

/**
 * Name, initials, photo and rating of the mechanic on a request, for the
 * owner's appointment cards. Comes from the offer summary
 * (GET /api/assistance/:id/offer-summary), which only the customer who posted
 * the request may read — so pass `enabled: false` for a mechanic viewer, and
 * for a request no mechanic has taken yet (the endpoint answers 409 then).
 */
export function useAppointmentMechanic(requestId: string, enabled: boolean): AppointmentMechanic | null {
    return useOfferSummary(requestId, enabled)?.mechanic ?? null;
}

/**
 * The company the provider of a tow or locksmith job works through, to show next to the person (null when the job did not go to a company, or
 * the backend does not say). Shares the read of `useAppointmentMechanic`: one request for both.
 */
export function useAppointmentCompany(requestId: string, enabled: boolean): string | null {
    return providerCompanyName(useOfferSummary(requestId, enabled));
}

function useOfferSummary(requestId: string, enabled: boolean): AssistanceOfferSummary | null {
    const [summary, setSummary] = useState<AssistanceOfferSummary | null>(() => cache.get(requestId) ?? null);

    useEffect(() => {
        if (!enabled) return;
        const cached = cache.get(requestId);
        if (cached) {
            setSummary(cached);
            return;
        }
        let alive = true;
        load(requestId).then((m) => {
            if (alive && m) setSummary(m);
        });
        return () => {
            alive = false;
        };
    }, [requestId, enabled]);

    return enabled ? summary : null;
}
