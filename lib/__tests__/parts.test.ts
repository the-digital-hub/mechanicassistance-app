import { distanceMiles, parseNearbyStores, partSearchLinks, partSearchQuery, vehicleSearchText } from '../parts';

describe('parts search', () => {
    it('puts the year first', () => {
        expect(vehicleSearchText('Ford Mustang (2024)')).toBe('2024 Ford Mustang');
        expect(vehicleSearchText('2021 VW Tiguan')).toBe('2021 VW Tiguan');
        expect(vehicleSearchText(null)).toBe('');
    });
    it('joins the vehicle and the part', () => {
        expect(partSearchQuery('Ford Mustang (2024)', ' brake pads ')).toBe('2024 Ford Mustang brake pads');
        expect(partSearchQuery(null, 'Wiper')).toBe('Wiper');
    });
    it('encodes the query in every link', () => {
        const links = partSearchLinks('Ford Mustang (2024)', 'brake pads');
        expect(links).toHaveLength(5);
        links.forEach((l) => expect(l.url).toContain('2024%20Ford%20Mustang%20brake%20pads'));
    });
});

describe('nearby stores', () => {
    it('measures distance in miles', () => {
        expect(distanceMiles(25.76, -80.19, 25.76, -80.19)).toBe(0);
        expect(distanceMiles(25.76, -80.19, 26.12, -80.14)).toBeGreaterThan(24);
        expect(distanceMiles(25.76, -80.19, 26.12, -80.14)).toBeLessThan(26);
    });
    it('sorts nearest first and drops entries without a position', () => {
        const stores = parseNearbyStores(
            [
                { id: 'far', displayName: { text: 'Far' }, location: { latitude: 25.9, longitude: -80.19 } },
                { id: 'none', displayName: { text: 'No position' } },
                { id: 'near', displayName: { text: 'Near' }, location: { latitude: 25.77, longitude: -80.19 }, currentOpeningHours: { openNow: true, nextCloseTime: '2026-12-07T23:00:00Z' } },
            ],
            25.76,
            -80.19,
        );
        expect(stores.map((s) => s.id)).toEqual(['near', 'far']);
        expect(stores[0].closesAt).toBe('2026-12-07T23:00:00Z');
        expect(stores[1].closesAt).toBeUndefined();
    });
});
