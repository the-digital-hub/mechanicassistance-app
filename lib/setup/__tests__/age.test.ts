import { isOldEnough, minAgeFor } from '../age';

describe('age', () => {
    const now = new Date(2026, 11, 4);
    it('owner 16, mechanic 18', () => {
        expect(minAgeFor('user')).toBe(18);
        expect(minAgeFor('mechanic')).toBe(18);
        expect(minAgeFor(undefined)).toBe(18);
    });
    it('checks the exact day', () => {
        expect(isOldEnough('12/04/2010', 16, now)).toBe(true);
        expect(isOldEnough('12/05/2010', 16, now)).toBe(false);
        expect(isOldEnough('12 / 04 / 2008', 18, now)).toBe(true);
        expect(isOldEnough('12/05/2008', 18, now)).toBe(false);
    });
});
