import { EXTRA_SUGGESTIONS, MAX_EXTRA_ITEMS, extraPrice, extrasBlocker, extrasOrder, extrasPayload, extrasTotal } from '../extras';

const item = (label: string, price: string) => ({ id: label, label, price });

describe('the extras a locksmith adds on site', () => {
    it('reads a price only when it is above zero, to the cent', () => {
        expect(extraPrice('85')).toBe(85);
        expect(extraPrice('85.456')).toBe(85.46);
        expect(extraPrice('$ 12.5')).toBe(12.5);
        expect(extraPrice('0')).toBeNull();
        expect(extraPrice('')).toBeNull();
        expect(extraPrice('abc')).toBeNull();
    });

    it('adds the items to the cent', () => {
        expect(extrasTotal([item('key', '85.10'), item('fob', '40.20')])).toBe(125.3);
        expect(extrasTotal([item('key', '85'), item('no price', '')])).toBe(85);
        expect(extrasTotal([])).toBe(0);
    });

    it('says what keeps the list from going to the owner', () => {
        expect(extrasBlocker([])).toBe('needItem');
        expect(extrasBlocker([item('  ', '10')])).toBe('needName');
        expect(extrasBlocker([item('key', '')])).toBe('needPrice');
        expect(extrasBlocker([item('key', '0')])).toBe('needPrice');
        expect(extrasBlocker([item('key', '85')])).toBeNull();
    });

    it('sends the items as the backend takes them: a trimmed name and a price', () => {
        expect(extrasPayload([item(' New key ', '85.5')])).toEqual([{ label: 'New key', price: 85.5 }]);
    });

    it('turns the approved items into the order the close-out reads, with no store', () => {
        const order = extrasOrder([{ label: 'New key', price: 85 }, { label: 'Fob', price: 40.5 }]);
        expect(order.partsTotal).toBe(125.5);
        expect(order.parts.map((p) => [p.label, p.price, p.checked])).toEqual([['New key', 85, true], ['Fob', 40.5, true]]);
        expect(order.store.name).toBe('');
    });

    it('offers a handful of quick items and caps a request at the backend\'s limit', () => {
        expect(EXTRA_SUGGESTIONS.length).toBeGreaterThan(2);
        expect(MAX_EXTRA_ITEMS).toBe(20);
    });
});
