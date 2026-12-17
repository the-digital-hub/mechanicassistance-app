import type { AssistanceRequest, MarketplaceOffer } from '@/lib/dao/interfaces';

type MyQuote = NonNullable<AssistanceRequest['myQuote']>;

/** The quote this provider sent, out of the offers the server lists for a request (the owner sees every one; a provider only theirs). */
export function myQuoteFrom(offers: readonly MarketplaceOffer[], userId: string): MyQuote | null {
    const mine = offers.find((o) => (o as { mechanicId?: string }).mechanicId === userId);
    if (!mine) return null;
    return { price: mine.price ?? null, status: mine.status, validUntil: mine.validUntil ?? null, createdAt: (mine as { createdAt?: string }).createdAt ?? null, eta: mine.eta ?? null };
}

/**
 * Marks each request with the provider's own quote. A towing request is quoted with offers and stays `pending` for everyone until the
 * owner picks one, so the feed alone cannot say "you already quoted this": the offers of each request are read, a few at a time, and a
 * failed read leaves that request as it was.
 */
export async function withMyQuotes(
    items: readonly AssistanceRequest[],
    userId: string,
    getOffers: (id: string) => Promise<MarketplaceOffer[]>,
    max = 30,
): Promise<AssistanceRequest[]> {
    const quotes = new Map<string, MyQuote | null>();
    await Promise.all(
        items.slice(0, max).map(async (r) => {
            try {
                quotes.set(r.id, myQuoteFrom(await getOffers(r.id), userId));
            } catch {
                /* keep the request as it is */
            }
        }),
    );
    return items.map((r) => (quotes.has(r.id) ? { ...r, myQuote: quotes.get(r.id) } : r));
}

/** A quote still waiting for the owner: sent and neither chosen, passed over, withdrawn nor expired. */
export function isTowQuoteSent(r: Pick<AssistanceRequest, 'myQuote'>): boolean {
    return !!r.myQuote && (r.myQuote.status ?? 'submitted') === 'submitted';
}

/** The quotes waiting, the latest sent first. */
export function towQuotesSent<T extends Pick<AssistanceRequest, 'myQuote'>>(list: readonly T[]): T[] {
    const at = (r: T) => (r.myQuote?.createdAt ? Date.parse(r.myQuote.createdAt) : 0) || 0;
    return list.filter(isTowQuoteSent).sort((a, b) => at(b) - at(a));
}
