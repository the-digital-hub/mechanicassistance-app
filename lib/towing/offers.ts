import type { MarketplaceOffer } from '@/lib/dao/interfaces';
import { canSelect, money, openOffersByTotal, totalOf } from '@/lib/scheduled/offers';

export { money, openOffersByTotal, totalOf };

/** A towing request, from its list row (`assistanceType`) or its `type`: its quotes screen is the one that waits for it, not the immediate search. */
export function isTowingRequest(r: { type?: string | null; assistanceType?: string | null } | null | undefined): boolean {
    return r?.assistanceType === 'towing' || r?.type === 'towing';
}

/** How a tow provider priced it: one closed price, or a base fee with miles included and a charge per extra mile. */
export type TowQuoteKind = 'fixed' | 'distance' | 'other';

export function quoteKind(offer: Pick<MarketplaceOffer, 'quoteType'>): TowQuoteKind {
    if (offer.quoteType === 'distance_terms') return 'distance';
    if (offer.quoteType === 'fixed' || offer.quoteType === 'final') return 'fixed';
    return 'other';
}

/**
 * Whether the owner can pick this quote now. A quote without a total the backend calculated (`customerTotal`) can never be
 * picked: the price is not invented from the provider's own `price`.
 */
export function canSelectTow(offer: MarketplaceOffer, now: Date = new Date()): boolean {
    return canSelect(offer, now);
}

/** The distance terms as the owner reads them, or null when the quote is not by distance or a term is missing. */
export function distanceTerms(offer: MarketplaceOffer): { base: string; includedMiles: number; perMile: string } | null {
    if (quoteKind(offer) !== 'distance') return null;
    const included = Number(offer.includedMiles);
    if (!offer.basePrice || !Number.isFinite(included) || !offer.pricePerAdditionalMile) return null;
    return { base: offer.basePrice, includedMiles: included, perMile: offer.pricePerAdditionalMile };
}

/** "18 min" from the offer's `eta`, or null. Left as the provider wrote it. */
export function etaText(offer: Pick<MarketplaceOffer, 'eta'>): string | null {
    const eta = (offer.eta ?? '').trim();
    return eta ? eta : null;
}
