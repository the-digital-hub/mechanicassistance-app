import { forShops } from '../useMarketplaceFeed';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

describe('forShops', () => {
    it('is true when the owner takes the vehicle to a repair shop, false when the technician goes to it', () => {
        expect(forShops({ notes: 'At a repair shop · within 10 miles of the service address', date: null })).toBe(true);
        expect(forShops({ notes: 'Mobile service at the owner address', date: null })).toBe(false);
        expect(forShops({ notes: null, date: null })).toBe(false);
    });
});
