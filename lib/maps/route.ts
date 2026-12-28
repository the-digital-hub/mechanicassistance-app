import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { decodePolyline, LatLng } from './polyline';

export interface DrivingRoute {
    /** Driving time with the traffic of the moment, in whole minutes (at least 1). */
    minutes: number;
    miles: number;
    points: LatLng[];
}

interface RoutesResponse {
    routes?: { duration?: string; distanceMeters?: number; polyline?: { encodedPolyline?: string } }[];
}

/** Reads Google's Routes answer ("duration": "885s", meters, encoded line) into minutes, miles and the line to draw. Null when there is no route. */
export function parseRoute(json: RoutesResponse | null | undefined): DrivingRoute | null {
    const r = json?.routes?.[0];
    if (!r) return null;
    const seconds = Number.parseFloat((r.duration ?? '').replace('s', ''));
    if (!Number.isFinite(seconds) || r.distanceMeters === undefined) return null;
    return {
        minutes: Math.max(1, Math.round(seconds / 60)),
        miles: Math.round((r.distanceMeters / 1609.34) * 10) / 10,
        points: r.polyline?.encodedPolyline ? decodePolyline(r.polyline.encodedPolyline) : [],
    };
}

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

/**
 * The driving route between two points (through the `via` stops, in order, when there are any) (Google Routes API, same key as the stores search). Null when the build has no key or Google does
 * not answer: the screen then keeps its own estimate instead of showing nothing.
 */
export async function fetchDrivingRoute(from: LatLng, to: LatLng, via: LatLng[] = []): Promise<DrivingRoute | null> {
    const key = (Constants.expoConfig?.extra as { googlePlacesApiKey?: string } | undefined)?.googlePlacesApiKey;
    if (!key) return null;
    try {
        const res = await fetch(ROUTES_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': key,
                // A key restricted to the app only answers when the request says which app it is.
                ...(Platform.OS === 'ios' && Constants.expoConfig?.ios?.bundleIdentifier ? { 'X-Ios-Bundle-Identifier': Constants.expoConfig.ios.bundleIdentifier } : {}),
                ...(Platform.OS === 'android' && Constants.expoConfig?.android?.package ? { 'X-Android-Package': Constants.expoConfig.android.package } : {}),
                'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
            },
            body: JSON.stringify({
                origin: { location: { latLng: from } },
                destination: { location: { latLng: to } },
                ...(via.length ? { intermediates: via.map((v) => ({ location: { latLng: v } })) } : {}),
                travelMode: 'DRIVE',
                routingPreference: 'TRAFFIC_AWARE',
            }),
        });
        if (!res.ok) {
            console.warn(`[route] Routes API failed (${res.status}): ${(await res.text().catch(() => '')).slice(0, 200)}`);
            return null;
        }
        return parseRoute((await res.json()) as RoutesResponse);
    } catch (e) {
        console.warn('[route] Routes API failed', e);
        return null;
    }
}
