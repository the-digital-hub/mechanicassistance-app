import { distanceMiles, parseNearbyStores, savedVehicleSpecs, sortStores, todayHours, vehicleDisplayText, vehicleSearchText, vehicleSpecs } from '../parts';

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

describe('parsePhotonStores', () => {
    it('keeps named shops with a position, nearest first, with their address', () => {
        const { parsePhotonStores } = jest.requireActual('../parts');
        const out = parsePhotonStores([
            { geometry: { coordinates: [-80.2, 25.9] }, properties: { name: 'Far Parts', osm_id: 1, osm_type: 'N' } },
            { geometry: { coordinates: [-80.2, 25.801] }, properties: { name: 'NAPA', osm_id: 2, osm_type: 'W', housenumber: '10', street: 'Main St', city: 'Miami' } },
            { geometry: { coordinates: [-80.2, 25.8] }, properties: {} },
        ], 25.8, -80.2);
        expect(out.map((x: { name: string }) => x.name)).toEqual(['NAPA', 'Far Parts']);
        expect(out[0]).toMatchObject({ address: '10 Main St, Miami' });
    });
});

describe('openNowFromOsmHours', () => {
    const { openNowFromOsmHours } = jest.requireActual('../parts');
    const at = (iso: string) => new Date(iso); // local time
    it('says open with the closing time, per day of the week', () => {
        const mon = at('2026-12-07T10:00:00'); // Monday
        expect(openNowFromOsmHours('Mo-Sa 07:30-22:00; Su 08:00-20:00', mon)).toMatchObject({ openNow: true });
        expect(new Date(openNowFromOsmHours('Mo-Sa 07:30-22:00; Su 08:00-20:00', mon).closesAt).getHours()).toBe(22);
        expect(openNowFromOsmHours('Mo-Sa 07:30-22:00; Su 08:00-20:00', at('2026-12-07T23:00:00'))).toEqual({ openNow: false });
        expect(openNowFromOsmHours('Mo-Sa 07:30-22:00; Su 08:00-20:00', at('2026-12-13T07:00:00'))).toEqual({ openNow: false }); // Sunday opens at 8
    });
    it('handles 24/7, off days and unknown formats', () => {
        expect(openNowFromOsmHours('24/7')).toEqual({ openNow: true });
        expect(openNowFromOsmHours('Mo-Sa 09:00-18:00; Su off', at('2026-12-13T12:00:00'))).toEqual({ openNow: false });
        expect(openNowFromOsmHours('sunrise-sunset')).toBeUndefined();
        expect(openNowFromOsmHours(undefined)).toBeUndefined();
    });
});

describe('opening hours', () => {
    const week = ['Monday: 8:00 AM – 9:00 PM', 'Tuesday: 8:00 AM – 9:00 PM', 'Wednesday: 8:00 AM – 9:00 PM', 'Thursday: 8:00 AM – 9:00 PM', 'Friday: 8:00 AM – 9:00 PM', 'Saturday: 8:00 AM – 8:00 PM', 'Sunday: Closed'];
    it('picks today out of the week (the list starts on Monday)', () => {
        expect(todayHours(week, new Date('2026-12-07T12:00:00'))).toBe('8:00 AM – 9:00 PM'); // Monday
        expect(todayHours(week, new Date('2026-12-12T12:00:00'))).toBe('8:00 AM – 8:00 PM'); // Saturday
        expect(todayHours(week, new Date('2026-12-13T12:00:00'))).toBe('Closed'); // Sunday
    });
    it('is null when the store has no hours, and Google\'s weekday lines reach the store', () => {
        expect(todayHours(undefined)).toBeNull();
        const [store] = parseNearbyStores([{ id: 'a', displayName: { text: 'AutoZone' }, location: { latitude: 25.77, longitude: -80.19 }, currentOpeningHours: { openNow: true, weekdayDescriptions: week } }], 25.76, -80.19);
        expect(store.hours).toEqual(week);
    });
});

describe('store order', () => {
    const s = (name: string, openNow: boolean | undefined, distanceMiles: number) => ({ id: name, name, address: '', latitude: 0, longitude: 0, distanceMiles, openNow });
    const stores = [s('Zeta', true, 1), s('Beta', false, 0.5), s('Alpha', true, 3), s('Gamma', undefined, 2), s('Acme', false, 4)];
    it('lists the open ones first, then those without hours, then the closed, each A to Z', () => {
        expect(sortStores(stores, 'openFirst').map((x) => x.name)).toEqual(['Alpha', 'Zeta', 'Gamma', 'Acme', 'Beta']);
    });
    it('can list the closest first', () => {
        expect(sortStores(stores, 'closest').map((x) => x.name)).toEqual(['Beta', 'Zeta', 'Gamma', 'Alpha', 'Acme']);
    });
});

describe('vehicle display text', () => {
    it('writes make model (year), turning a leading year around', () => {
        expect(vehicleDisplayText('Ford Mustang (2024)')).toBe('2024 Ford Mustang');
        expect(vehicleDisplayText('2008 HUMMER H2')).toBe('2008 HUMMER H2');
        expect(vehicleDisplayText(null)).toBe('');
    });
});

describe('savedVehicleSpecs', () => {
    it('turns what the owner saved into the shape the specs use', () => {
        const r = savedVehicleSpecs({ trim: 'Premium', displacementL: 3, engineCylinders: 6, engineHp: 333, driveType: 'AWD', transmissionStyle: 'Automatic' });
        expect(vehicleSpecs(r)).toEqual(['Premium', '3L 6-cyl 333 hp', 'AWD', 'Automatic']);
    });
    it('is null when the car has none, so the VIN decoder is still asked', () => {
        expect(savedVehicleSpecs({ trim: null, engineHp: null })).toBeNull();
        expect(savedVehicleSpecs(null)).toBeNull();
    });
});
