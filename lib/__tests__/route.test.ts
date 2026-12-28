import { parseRoute } from '../maps/route';

describe('parseRoute', () => {
    it('turns Google\'s answer into minutes, miles and the line to draw', () => {
        const route = parseRoute({ routes: [{ duration: '885s', distanceMeters: 8550, polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' } }] });
        expect(route?.minutes).toBe(15); // 14.75 min
        expect(route?.miles).toBe(5.3);
        expect(route?.points).toHaveLength(3);
        expect(route?.points[0]).toEqual({ latitude: 38.5, longitude: -120.2 });
    });

    it('never says 0 minutes, and is null when there is no route', () => {
        expect(parseRoute({ routes: [{ duration: '10s', distanceMeters: 40 }] })?.minutes).toBe(1);
        expect(parseRoute({ routes: [] })).toBeNull();
        expect(parseRoute(null)).toBeNull();
        expect(parseRoute({ routes: [{ duration: 'x', distanceMeters: 40 }] })).toBeNull();
    });
});
