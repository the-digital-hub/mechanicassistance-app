import type { AssistanceRequest, MarketplaceOffer } from '@/lib/dao/interfaces';
import { isTowQuoteSent, myQuoteFrom, towQuotesSent, withMyQuotes } from '../myQuote';

const offer = (over: Partial<MarketplaceOffer> & { mechanicId?: string; createdAt?: string }) =>
    ({ id: 'o1', status: 'submitted', quoteType: 'final', price: '300.00', eta: '30 min', createdAt: '2026-12-16T16:55:42.015Z', ...over }) as MarketplaceOffer;
const req = (id: string, over: Partial<AssistanceRequest> = {}) => ({ id, status: 'pending', ...over }) as AssistanceRequest;

describe('myQuoteFrom', () => {
    it('takes the offer of this provider, with its price, arrival and date', () => {
        const q = myQuoteFrom([offer({ mechanicId: 'other', price: '500.00' }), offer({ mechanicId: 'me' })], 'me');
        expect(q).toEqual({ price: '300.00', status: 'submitted', validUntil: null, createdAt: '2026-12-16T16:55:42.015Z', eta: '30 min' });
    });

    it('is null when this provider has not quoted', () => {
        expect(myQuoteFrom([offer({ mechanicId: 'other' })], 'me')).toBeNull();
        expect(myQuoteFrom([], 'me')).toBeNull();
    });
});

describe('withMyQuotes', () => {
    it('marks the requests this provider quoted and leaves the others alone', async () => {
        const getOffers = jest.fn(async (id: string) => (id === 'a' ? [offer({ mechanicId: 'me' })] : []));
        const out = await withMyQuotes([req('a'), req('b')], 'me', getOffers);
        expect(out[0].myQuote?.price).toBe('300.00');
        expect(out[1].myQuote).toBeNull();
    });

    it('keeps a request as it was when its offers cannot be read', async () => {
        const out = await withMyQuotes([req('a', { myQuote: null })], 'me', async () => { throw new Error('boom'); });
        expect(out).toHaveLength(1);
        expect(out[0].id).toBe('a');
    });

    it('reads no more than the cap', async () => {
        const getOffers = jest.fn(async () => []);
        await withMyQuotes(Array.from({ length: 5 }, (_, i) => req(String(i))), 'me', getOffers, 2);
        expect(getOffers).toHaveBeenCalledTimes(2);
    });
});

describe('quotes sent', () => {
    it('counts only the ones still waiting, the latest first', () => {
        const a = req('a', { myQuote: { status: 'submitted', createdAt: '2026-12-16T10:00:00Z' } });
        const b = req('b', { myQuote: { status: 'submitted', createdAt: '2026-12-16T12:00:00Z' } });
        const c = req('c', { myQuote: { status: 'not_selected', createdAt: '2026-12-16T13:00:00Z' } });
        const d = req('d', { myQuote: null });
        expect(towQuotesSent([a, b, c, d]).map((r) => r.id)).toEqual(['b', 'a']);
        expect(isTowQuoteSent(c)).toBe(false);
        expect(isTowQuoteSent(d)).toBe(false);
    });
});
