import { hasSentQuote, isQuoteWaiting, quotesWaiting } from '../quotes';

const now = Date.parse('2026-11-22T12:00:00Z');
const quote = (status: string | undefined, closes: string | null) => ({ myQuote: { price: '500.00', status }, offersCloseAt: closes });

describe('quotes sent on scheduled requests', () => {
    it('knows a request that already has a quote of this technician', () => {
        expect(hasSentQuote({ myQuote: { price: '1' } })).toBe(true);
        expect(hasSentQuote({ myQuote: null })).toBe(false);
        expect(hasSentQuote({})).toBe(false);
    });

    it('waits only while submitted and before the customer window closes', () => {
        expect(isQuoteWaiting(quote('submitted', '2026-11-23T12:00:00Z'), now)).toBe(true);
        expect(isQuoteWaiting(quote(undefined, null), now)).toBe(true);
        expect(isQuoteWaiting(quote('submitted', '2026-11-21T12:00:00Z'), now)).toBe(false);
        expect(isQuoteWaiting(quote('not_selected', '2026-11-23T12:00:00Z'), now)).toBe(false);
        expect(isQuoteWaiting({ offersCloseAt: '2026-11-23T12:00:00Z' }, now)).toBe(false);
    });

    it('lists the ones closing first on top, undated last', () => {
        const a = { id: 'a', ...quote('submitted', '2026-11-25T12:00:00Z') };
        const b = { id: 'b', ...quote('submitted', '2026-11-23T12:00:00Z') };
        const c = { id: 'c', ...quote('submitted', null) };
        const gone = { id: 'd', ...quote('expired', '2026-11-23T12:00:00Z') };
        expect(quotesWaiting([a, c, gone, b], now).map((r) => r.id)).toEqual(['b', 'a', 'c']);
    });
});

describe('replyDeadline', () => {
    const { replyDeadline } = require('../quotes');
    it('never runs past the day and hour the job is wanted', () => {
        expect(replyDeadline('2026-12-06T21:13:00.000Z', '2026-12-04T23:30:00.000Z')).toBe('2026-12-04T23:30:00.000Z');
    });
    it('keeps the window when it closes first, or when the date has no hour', () => {
        expect(replyDeadline('2026-12-03T21:13:00.000Z', '2026-12-04T23:30:00.000Z')).toBe('2026-12-03T21:13:00.000Z');
        expect(replyDeadline('2026-12-06T21:13:00.000Z', '2026-12-04')).toBe('2026-12-06T21:13:00.000Z');
        expect(replyDeadline(null, '2026-12-04T23:30:00.000Z')).toBeNull();
    });
});

describe('isOpenForQuotes', () => {
    const { isOpenForQuotes } = require('../quotes');
    it('a scheduled request whose quote window has closed is over', () => {
        expect(isOpenForQuotes({ type: 'scheduled', offersCloseAt: '2026-11-22T11:00:00Z' }, now)).toBe(false);
        expect(isOpenForQuotes({ type: 'scheduled', offersCloseAt: '2026-11-22T12:00:00Z' }, now)).toBe(false);
    });
    it('is open while the window is, or when it has no date', () => {
        expect(isOpenForQuotes({ type: 'scheduled', offersCloseAt: '2026-11-22T13:00:00Z' }, now)).toBe(true);
        expect(isOpenForQuotes({ type: 'scheduled', offersCloseAt: null }, now)).toBe(true);
    });
    it('other kinds of request have no window', () => {
        expect(isOpenForQuotes({ type: 'immediate', offersCloseAt: '2026-11-22T11:00:00Z' }, now)).toBe(true);
        expect(isOpenForQuotes({ type: 'videocall' }, now)).toBe(true);
    });
});
