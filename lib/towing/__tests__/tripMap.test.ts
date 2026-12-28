import { tripMapData } from '../tripMap';

const pickup = { latitude: 26.1003, longitude: -80.3998 };
const base = { canMove: false, canShiftToNeutral: false, wheelsLocked: false, hasHeightRestriction: false, needsWinch: false, isRolledOver: false, keysAvailable: true };

describe('tripMapData', () => {
    it('uses the backend route miles when it has them', () => {
        const data = tripMapData({ ...base, destinationLat: 26.2, destinationLng: -80.3, routeDistanceKm: 16.09344, routeEtaMinutes: 24.4 }, pickup);
        expect(data).toEqual({ destination: { latitude: 26.2, longitude: -80.3 }, miles: 10, kind: 'road', minutes: 24 });
    });

    it('falls back to the straight line between pickup and destination', () => {
        const data = tripMapData({ ...base, destinationLat: 26.1003, destinationLng: -80.2998 }, pickup);
        expect(data?.kind).toBe('straight');
        expect(data?.minutes).toBeNull();
        expect(data?.miles).toBeGreaterThan(5.9);
        expect(data?.miles).toBeLessThan(6.3);
    });

    it('reads details that arrive as a JSON string', () => {
        const data = tripMapData(JSON.stringify({ ...base, destinationLat: 26.2, destinationLng: -80.3, routeDistanceKm: 8.04672 }), pickup);
        expect(data?.miles).toBe(5);
    });

    it('has no map data when the destination is agreed on the scene, has no coordinates, or the request is not a tow', () => {
        expect(tripMapData({ ...base, destinationTBD: true, destinationLat: 26.2, destinationLng: -80.3 }, pickup)).toBeNull();
        expect(tripMapData({ ...base, destinationAddress: 'Somewhere' }, pickup)).toBeNull();
        expect(tripMapData(null, pickup)).toBeNull();
    });

    it('needs the pickup to measure a straight line, but not to show the backend route', () => {
        expect(tripMapData({ ...base, destinationLat: 26.2, destinationLng: -80.3 }, null)).toBeNull();
        expect(tripMapData({ ...base, destinationLat: 26.2, destinationLng: -80.3, routeDistanceKm: 3 }, null)?.kind).toBe('road');
    });
});
