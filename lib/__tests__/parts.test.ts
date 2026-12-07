import { distanceMiles, parseNearbyStores, vehicleSearchText, vehicleSpecs } from '../parts';

describe('vehicle text', () => {
    it('puts the year first', () => {
        expect(vehicleSearchText('Ford Mustang (2024)')).toBe('2024 Ford Mustang');
        expect(vehicleSearchText('2021 VW Tiguan')).toBe('2021 VW Tiguan');
        expect(vehicleSearchText(null)).toBe('');
    });
});

describe('vehicleSpecs', () => {
    it('lists trim, engine, drive and transmission, skipping what is missing', () => {
        expect(vehicleSpecs({ trim: 'GT', displacementL: 5, engineCylinders: 8, engineHP: 460, driveType: 'RWD', transmissionStyle: 'Automatic' })).toEqual(['GT', '5L 8-cyl 460 hp', 'RWD', 'Automatic']);
        expect(vehicleSpecs({ displacementL: 2.5, trim: null })).toEqual(['2.5L']);
        expect(vehicleSpecs(null)).toEqual([]);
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

describe('parseOsmStores', () => {
    it('keeps named shops with a position, nearest first, with address and phone', () => {
        const { parseOsmStores } = jest.requireActual('../parts');
        const out = parseOsmStores([
            { id: 1, type: 'node', lat: 25.9, lon: -80.2, tags: { name: 'Far Parts' } },
            { id: 2, type: 'way', center: { lat: 25.801, lon: -80.2 }, tags: { name: 'NAPA', 'addr:housenumber': '10', 'addr:street': 'Main St', 'addr:city': 'Miami', phone: '+1 305 555 0100' } },
            { id: 3, type: 'node', lat: 25.8, lon: -80.2, tags: {} },
        ], 25.8, -80.2);
        expect(out.map((s: { name: string }) => s.name)).toEqual(['NAPA', 'Far Parts']);
        expect(out[0]).toMatchObject({ address: '10 Main St, Miami', phone: '+1 305 555 0100' });
    });
});
