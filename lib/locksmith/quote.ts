import { cleanQuoteNote, etaLabel, parseQuotePrice } from '@/lib/towing/quote';

/**
 * What a locksmith sends when quoting a request: one total price and when they can arrive (`POST /assistance/:id/offers { price, eta }`, the
 * same body as the tow provider's). A locksmith arrives sooner than a tow truck, so the choices are shorter.
 */
export const LOCKSMITH_ETA_CHOICES = [10, 15, 20, 30, 45, 60] as const;

/** When on, the locksmith's quote form offers a note and sends it with the offer. Off until the server accepts it (MA-732). */
export const LOCKSMITH_QUOTE_NOTE_LIVE = false;

/** The body of the offer, or null while the price or the arrival is missing. The note is left out of the body when there is none. */
export function locksmithOffer(priceRaw: string, etaMinutes: number | null, note?: string | null): { price: string; eta: string; note?: string } | null {
    const price = parseQuotePrice(priceRaw);
    if (!price || etaMinutes == null) return null;
    const clean = cleanQuoteNote(note);
    return { price, eta: etaLabel(etaMinutes), ...(clean ? { note: clean } : {}) };
}
