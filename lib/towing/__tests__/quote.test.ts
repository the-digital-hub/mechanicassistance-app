import { ETA_CHOICES, etaLabel, parseQuotePrice, towingOffer } from '../quote';

describe('parseQuotePrice', () => {
    it.each([
        ['150', '150.00'],
        ['150.5', '150.50'],
        ['$ 150.50', '150.50'],
        ['1,250.00', '1250.00'],
        ['99.9', '99.90'],
        ['75,5', '75.50'],
    ])('reads %s as %s', (raw, price) => expect(parseQuotePrice(raw)).toBe(price));

    it.each(['', '0', '0.00', '-5', 'abc', '12.345', '100000', '1.2.3'])('refuses %p', (raw) => expect(parseQuotePrice(raw)).toBeNull());
});

describe('etaLabel', () => {
    it('writes minutes, hours, and hours with minutes', () => {
        expect(etaLabel(45)).toBe('45 min');
        expect(etaLabel(60)).toBe('1 h');
        expect(etaLabel(90)).toBe('1 h 30 min');
        expect(etaLabel(120)).toBe('2 h');
    });

    it('has an option for each of the choices', () => {
        expect(ETA_CHOICES.map(etaLabel)).toEqual(['15 min', '30 min', '45 min', '1 h', '1 h 30 min', '2 h']);
    });
});

describe('towingOffer', () => {
    it('is the price and the arrival, as the server takes them', () => {
        expect(towingOffer('180', 45)).toEqual({ price: '180.00', eta: '45 min' });
    });

    it('is nothing while one is missing', () => {
        expect(towingOffer('', 45)).toBeNull();
        expect(towingOffer('180', null)).toBeNull();
    });
});
