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

export interface ProviderReputation {
    rating: number | null;
    reviews: number;
    tows: number;
    /** When the provider joined the platform. */
    memberSince: Date | null;
    verified: boolean;
}

/**
 * What the owner may know about who quoted before choosing: the aggregate (rating, how many reviews, tows done, since when, verified),
 * never the exact identity. Null when the backend sent none of it: a quote without data is not "new on the platform".
 */
export function providerReputation(offer: Pick<MarketplaceOffer, 'providerRating' | 'providerReviewCount' | 'providerCompletedTows' | 'providerMemberSince' | 'providerVerified'> & Partial<Pick<MarketplaceOffer, 'providerCompletedJobs'>>): ProviderReputation | null {
    const rating = typeof offer.providerRating === 'number' && offer.providerRating > 0 ? offer.providerRating : null;
    const reviews = typeof offer.providerReviewCount === 'number' && offer.providerReviewCount > 0 ? Math.round(offer.providerReviewCount) : 0;
    // The jobs done, whatever the service (a locksmith's come under this name only); a tow's offer carries both, with the same number.
    const done = typeof offer.providerCompletedJobs === 'number' ? offer.providerCompletedJobs : offer.providerCompletedTows;
    const tows = typeof done === 'number' && done > 0 ? Math.round(done) : 0;
    const since = offer.providerMemberSince ? new Date(offer.providerMemberSince) : null;
    const memberSince = since && !Number.isNaN(since.getTime()) ? since : null;
    const verified = offer.providerVerified === true;
    if (rating === null && reviews === 0 && tows === 0 && memberSince === null && !verified) return null;
    return { rating, reviews, tows, memberSince, verified };
}

/**
 * What the owner sees as the tow's price: the provider's price with the platform fee folded in, so the fee never shows as a line of its own.
 * Taxes stay apart and the total is untouched. Cents, so 150.10 + 25.20 is exactly 175.30.
 * When the breakdown does not carry the provider's price (a locksmith's quote came without it), the value is what is left of the total once the
 * taxes are taken out: it is the same figure, so the line never shows empty next to a total and taxes.
 */
export function towValue(customerTotal: Partial<Pick<NonNullable<MarketplaceOffer['customerTotal']>, 'serviceAmount' | 'baseAmount' | 'fees' | 'amount' | 'taxes'>>): number | null {
    // The closed figure the backend sends (service and fees in one, MA-727): it is the line as it is.
    const closed = parseFloat(customerTotal.serviceAmount ?? '');
    if (Number.isFinite(closed)) return Math.round(closed * 100) / 100;
    const base = parseFloat(customerTotal.baseAmount ?? '');
    if (!Number.isFinite(base)) {
        const total = parseFloat(customerTotal.amount ?? '');
        if (!Number.isFinite(total)) return null;
        const taxes = parseFloat(customerTotal.taxes ?? '');
        return Math.round((total - (Number.isFinite(taxes) ? taxes : 0)) * 100) / 100;
    }
    const fees = parseFloat(customerTotal.fees ?? '');
    return Math.round((base + (Number.isFinite(fees) ? fees : 0)) * 100) / 100;
}

