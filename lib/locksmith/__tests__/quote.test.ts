import { LOCKSMITH_ETA_CHOICES, LOCKSMITH_QUOTE_NOTE_LIVE, locksmithOffer } from '../quote';

describe('the locksmith quote', () => {
    it('is the price as the server takes it and the arrival as the owner reads it', () => {
        expect(locksmithOffer('85', 20)).toEqual({ price: '85.00', eta: '20 min' });
        expect(locksmithOffer('$ 120.5', 60)).toEqual({ price: '120.50', eta: '1 h' });
        expect(locksmithOffer('1,250.00', 45)).toEqual({ price: '1250.00', eta: '45 min' });
    });

    it('is nothing while the price or the arrival is missing, or the price is not above zero', () => {
        expect(locksmithOffer('', 20)).toBeNull();
        expect(locksmithOffer('85', null)).toBeNull();
        expect(locksmithOffer('0', 20)).toBeNull();
        expect(locksmithOffer('abc', 20)).toBeNull();
    });

    it('offers short arrivals, a locksmith being sooner than a tow truck', () => {
        expect(Math.min(...LOCKSMITH_ETA_CHOICES)).toBeLessThanOrEqual(10);
        expect(Math.max(...LOCKSMITH_ETA_CHOICES)).toBeLessThanOrEqual(60);
    });
});

describe('the locksmith quote note', () => {
    it('is added to the offer only when there is one', () => {
        expect(locksmithOffer('85', 20, 'Includes the programmed key')).toEqual({ price: '85.00', eta: '20 min', note: 'Includes the programmed key' });
        expect(locksmithOffer('85', 20, '  ')).toEqual({ price: '85.00', eta: '20 min' });
    });

    it('stays off until the server accepts the field (MA-732)', () => {
        expect(LOCKSMITH_QUOTE_NOTE_LIVE).toBe(false);
    });
});
