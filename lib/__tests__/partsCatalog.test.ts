import { suggestParts } from '../partsCatalog';

const labels = (q: string, lang = 'en') => suggestParts(q, lang).map((s) => s.label);

describe('suggestParts', () => {
    it('lists brake parts, split by axle, as soon as "brake" is typed', () => {
        const found = labels('brake');
        expect(found).toContain('Front brake pads');
        expect(found).toContain('Rear brake pads');
        expect(labels('brake fl')).toContain('Brake fluid');
    });
    it('puts names that start with the text first', () => {
        expect(labels('brake pa')[0]).toBe('Front brake pads');
        expect(labels('wiper')[0]).toMatch(/Wiper blades|wiper blades/i);
    });
    it('keeps one axle when it is typed', () => {
        const found = labels('rear brake');
        expect(found).toContain('Rear brake pads');
        expect(found).not.toContain('Front brake pads');
        expect(found).not.toContain('Brake fluid');
    });
    it('answers in Spanish, ignoring accents', () => {
        expect(labels('bateria', 'es')).toContain('Batería');
        expect(labels('pastilla', 'es')).toContain('Pastillas de freno (eje delantero)');
        expect(labels('frenos', 'es').length).toBeGreaterThan(2);
    });
    it('finds by the other language and by a keyword', () => {
        expect(labels('ruleman', 'es')[0]).toContain('Rodamiento');
        expect(labels('tyre')).toContain('Tire');
    });
    it('returns nothing for an empty or unknown text', () => {
        expect(labels('')).toEqual([]);
        expect(labels('xyzzy')).toEqual([]);
    });
});
