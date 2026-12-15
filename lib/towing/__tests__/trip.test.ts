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
