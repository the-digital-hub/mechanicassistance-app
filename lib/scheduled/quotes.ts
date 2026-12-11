import type { AssistanceRequest } from '@/lib/dao/interfaces';

/** True once this technician has sent a quote on the request (whatever became of it): it no longer belongs with the new requests. */
export function hasSentQuote(r: Pick<AssistanceRequest, 'myQuote'>): boolean {
    return !!r.myQuote;
}

/**
 * A scheduled request whose window to receive quotes has closed is over: it cannot be quoted any more, so it does not belong with the new
 * requests (the days it asks for have usually passed too). Other kinds of request have no such window.
 */
export function isOpenForQuotes(r: Pick<AssistanceRequest, 'type' | 'offersCloseAt'>, now: number = Date.now()): boolean {
    if (r.type !== 'scheduled') return true;
    const end = r.offersCloseAt ? Date.parse(r.offersCloseAt) : NaN;
    return !Number.isFinite(end) || end > now;
}

/** A quote still waiting for the customer: sent, not decided, and the customer's window has not closed. */
export function isQuoteWaiting(r: Pick<AssistanceRequest, 'myQuote' | 'offersCloseAt'>, now: number = Date.now()): boolean {
    if (!r.myQuote) return false;
    const status = r.myQuote.status ?? 'submitted';
    if (status !== 'submitted') return false;
    const end = r.offersCloseAt ? Date.parse(r.offersCloseAt) : NaN;
    return !Number.isFinite(end) || end > now;
}

/** The quotes waiting for the customer, the one that closes first on top (the ones without a date last). */
export function quotesWaiting<T extends Pick<AssistanceRequest, 'myQuote' | 'offersCloseAt'>>(list: readonly T[], now: number = Date.now()): T[] {
    const at = (r: T) => (r.offersCloseAt ? Date.parse(r.offersCloseAt) : Infinity);
    return list.filter((r) => isQuoteWaiting(r, now)).sort((a, b) => at(a) - at(b));
}

/**
 * When the customer can still answer: the window the backend set, but never after the day and hour the job is wanted (a reply due
 * after the visit is meaningless). A date without a time of day (`2026-12-04`) is left alone, since it says no hour to stop at.
 */
export function replyDeadline(offersCloseAt: string | null | undefined, wantedAt: string | null | undefined): string | null {
    if (!offersCloseAt) return null;
    if (!wantedAt || !/T\d{2}:\d{2}/.test(wantedAt)) return offersCloseAt;
    const close = Date.parse(offersCloseAt);
    const start = Date.parse(wantedAt);
    if (!Number.isFinite(close) || !Number.isFinite(start)) return offersCloseAt;
    return start < close ? new Date(start).toISOString() : offersCloseAt;
}
