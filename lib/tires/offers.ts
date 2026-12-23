import type { AssistanceRequest, MarketplaceOffer, OfferPart } from '@/lib/dao/interfaces';

export function isTireRequest(request: Pick<AssistanceRequest, 'type' | 'assistanceType'> | null | undefined): boolean {
    return request?.type === 'tires' || request?.assistanceType === 'tires';
}

/** The tires of an offer: the parts that say whether they are new or used. */
export function tireLines(offer: MarketplaceOffer): OfferPart[] {
    return (offer.parts ?? []).filter((p) => p.condition === 'new' || p.condition === 'used');
}

/** The note a Tire Center wrote. The summary line the portal builds from the same structured fields is dropped. */
export function tireOfferNote(offer: MarketplaceOffer): string {
    const text = (offer.description ?? '').trim();
    return tireLines(offer).length && /^Modality:.*\|/.test(text) ? '' : text;
}

/**
 * A Tire Center request is a scheduled one (offers, then an appointment). If the server files it under its own
 * type, the app reads it as scheduled with `assistanceType: 'tires'`, so it follows the same screens.
 */
export function asScheduled<T>(row: T): T {
    const r = row as { type?: string; assistanceType?: string } | null | undefined;
    return r?.type === 'tires' ? ({ ...r, type: 'scheduled', assistanceType: 'tires' } as T) : row;
}
