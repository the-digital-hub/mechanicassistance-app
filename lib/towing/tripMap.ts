import { parseTowingDetails } from './draft';

const KM_PER_MILE = 1.609344;
const EARTH_KM = 6371;

export interface TripPoint {
    latitude: number;
    longitude: number;
}

export interface TripMapData {
    destination: TripPoint;
    /** Miles of the drive: the backend's route when it has one ('road'), else the straight line between both points ('straight'). */
    miles: number;
    kind: 'road' | 'straight';
    minutes: number | null;
}

function straightKm(a: TripPoint, b: TripPoint): number {
    const rad = (d: number) => (d * Math.PI) / 180;
    const dLat = rad(b.latitude - a.latitude);
    const dLng = rad(b.longitude - a.longitude);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * What the provider's detail map needs: where the vehicle goes and how far.
 * Null when the destination is agreed on the scene or has no coordinates, so there is no line to draw.
 */
export function tripMapData(rawDetails: unknown, pickup: TripPoint | null): TripMapData | null {
    const details = parseTowingDetails(rawDetails);
    if (!details || details.destinationTBD) return null;
    const lat = Number(details.destinationLat);
    const lng = Number(details.destinationLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const destination = { latitude: lat, longitude: lng };
    const km = typeof details.routeDistanceKm === 'number' && details.routeDistanceKm > 0 ? details.routeDistanceKm : null;
    const minutes = typeof details.routeEtaMinutes === 'number' && details.routeEtaMinutes > 0 ? Math.round(details.routeEtaMinutes) : null;
    if (km !== null) return { destination, miles: round1(km / KM_PER_MILE), kind: 'road', minutes };
    if (!pickup) return null;
    return { destination, miles: round1(straightKm(pickup, destination) / KM_PER_MILE), kind: 'straight', minutes: null };
}
