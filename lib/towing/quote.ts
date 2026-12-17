/**
 * What a tow provider sends when quoting a request: one total price and when they can arrive. That is all the offers endpoint takes for a
 * towing request today (`{ price, eta }`); terms by distance are not accepted by the server yet, so they are not offered.
 */
export const QUOTE_MAX = 99999.99;

/** Minutes the provider can pick for the arrival. */
export const ETA_CHOICES = [15, 30, 45, 60, 90, 120] as const;

/** `"150"`, `"$ 150.5"` or `"1,250.00"` → `"150.00"`, `"150.50"`, `"1250.00"`; null when it is not a price above zero within the limit. */
export function parseQuotePrice(raw: string): string | null {
    const cleaned = raw.replace(/[$\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
    if (!/^\d+([.,]\d{1,2})?$/.test(cleaned)) return null;
    const value = Number(cleaned.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0 || value > QUOTE_MAX) return null;
    return value.toFixed(2);
}

/** `45` → `"45 min"`, `60` → `"1 h"`, `90` → `"1 h 30 min"`: the arrival as the owner reads it. */
export function etaLabel(minutes: number): string {
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The longest note a provider can add to a quote. */
export const QUOTE_NOTE_MAX = 280;

/**
 * When on, the quote form of a tow provider offers a note and sends it with the offer (`{ price, eta, note }`). Off until the server accepts it
 * (MA-732): the endpoint rejects any other field with a 400, which would fail the whole quote.
 */
export const TOWING_QUOTE_NOTE_LIVE = false;

/** The note as it is sent: one line of text, trimmed and cut to `QUOTE_NOTE_MAX`; null when there is nothing. */
export function cleanQuoteNote(raw: string | null | undefined): string | null {
    const text = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, QUOTE_NOTE_MAX).trim();
    return text || null;
}

/** The body of the offer, or null while the price or the arrival is missing. The note is left out of the body when there is none. */
export function towingOffer(priceRaw: string, etaMinutes: number | null, note?: string | null): { price: string; eta: string; note?: string } | null {
    const price = parseQuotePrice(priceRaw);
    if (!price || etaMinutes == null) return null;
    const clean = cleanQuoteNote(note);
    return { price, eta: etaLabel(etaMinutes), ...(clean ? { note: clean } : {}) };
}
