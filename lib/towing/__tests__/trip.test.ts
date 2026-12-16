import { towingTrip } from '../trip';

describe('towingTrip', () => {
    it('reads the destination, the truck and the route', () => {
        expect(towingTrip({ destinationAddress: '1 Main St, Miami, FL', recommendedTruckType: 'wheel_lift', routeDistanceKm: 16.09344, routeEtaMinutes: 24.4 })).toEqual({
            destination: { kind: 'address', address: '1 Main St, Miami, FL' },
            truckType: 'Wheel lift',
            miles: 10,
            minutes: 24,
        });
    });

    it('reads a JSON string and either spelling of the destination flag', () => {
        expect(towingTrip(JSON.stringify({ destinationTbd: true }))?.destination).toEqual({ kind: 'tbd' });
        expect(towingTrip({ destinationTBD: true })?.destination).toEqual({ kind: 'tbd' });
    });

    it('leaves out what the backend did not work out', () => {
        expect(towingTrip({ canMove: true })).toEqual({ destination: null, truckType: null, miles: null, minutes: null });
    });

    it('is null when there is nothing readable', () => {
        expect(towingTrip(null)).toBeNull();
        expect(towingTrip('not json')).toBeNull();
    });
});

import { providerReputation } from '../offers';

describe('providerReputation', () => {
    it('gathers what the backend sent about who quoted', () => {
        const r = providerReputation({ providerRating: 4.8, providerReviewCount: 126, providerCompletedTows: 310, providerMemberSince: '2024-03-10T00:00:00.000Z', providerVerified: true });
        expect(r).toMatchObject({ rating: 4.8, reviews: 126, tows: 310, verified: true });
        expect(r?.memberSince?.getUTCFullYear()).toBe(2024);
    });

    it('is null when nothing came: a quote without data is not "new on the platform"', () => {
        expect(providerReputation({})).toBeNull();
        expect(providerReputation({ providerRating: 0, providerReviewCount: 0, providerCompletedTows: null, providerMemberSince: 'not a date', providerVerified: false })).toBeNull();
    });

    it('counts a locksmith\'s jobs from the field every service shares, and a tow\'s from either', () => {
        expect(providerReputation({ providerCompletedJobs: 42 })).toMatchObject({ tows: 42 });
        expect(providerReputation({ providerCompletedJobs: 7, providerCompletedTows: 7 })).toMatchObject({ tows: 7 });
        expect(providerReputation({ providerCompletedTows: 310 })).toMatchObject({ tows: 310 });
        // The shared field wins when both are there.
        expect(providerReputation({ providerCompletedJobs: 12, providerCompletedTows: 3 })).toMatchObject({ tows: 12 });
    });

    it('works with only some of the fields', () => {
        expect(providerReputation({ providerVerified: true })).toMatchObject({ rating: null, reviews: 0, tows: 0, memberSince: null, verified: true });
    });
});

import { towValue } from '../offers';

describe('towValue', () => {
    it('folds the platform fee into the tow price, to the cent', () => {
        expect(towValue({ baseAmount: '150.10', fees: '25.20' })).toBe(175.3);
        expect(towValue({ baseAmount: '150.00', fees: '25.00' })).toBe(175);
    });

    it('keeps the price when there is no fee, and is null without a price', () => {
        expect(towValue({ baseAmount: '150.00', fees: '' })).toBe(150);
        expect(towValue({ baseAmount: '', fees: '25.00' })).toBeNull();
    });

    it('reads the closed service figure the backend sends now (service and fees in one, MA-727), and it wins over the old shape', () => {
        expect(towValue({ serviceAmount: '347.50', amount: '371.83', taxes: '24.33' })).toBe(347.5);
        expect(towValue({ serviceAmount: '347.50', baseAmount: '300.00', fees: '47.50' })).toBe(347.5);
    });

    it('is what is left of the total after the taxes when the breakdown has no provider price, so the line is never empty', () => {
        expect(towValue({ baseAmount: '', fees: '', amount: '150.34', taxes: '9.84' })).toBe(140.5);
        expect(towValue({ baseAmount: undefined as unknown as string, fees: '', amount: '150.34', taxes: '9.84' })).toBe(140.5);
        expect(towValue({ baseAmount: '', fees: '', amount: '100.00', taxes: '' })).toBe(100);
        // The price, when there is one, still wins.
        expect(towValue({ baseAmount: '120.00', fees: '20.50', amount: '150.34', taxes: '9.84' })).toBe(140.5);
    });
});
