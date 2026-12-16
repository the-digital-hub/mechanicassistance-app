import { etaLabel, parseQuotePrice } from '@/lib/towing/quote';

/**
 * What a locksmith sends when quoting a request: one total price and when they can arrive (`POST /assistance/:id/offers { price, eta }`, the
 * same body as the tow provider's). A locksmith arrives sooner than a tow truck, so the choices are shorter.
 */
export const LOCKSMITH_ETA_CHOICES = [10, 15, 20, 30, 45, 60] as const;

/** The body of the offer, or null while the price or the arrival is missing. */
export function locksmithOffer(priceRaw: string, etaMinutes: number | null): { price: string; eta: string } | null {
    const price = parseQuotePrice(priceRaw);
    if (!price || etaMinutes == null) return null;
    return { price, eta: etaLabel(etaMinutes) };
}
