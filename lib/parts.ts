import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { VinDecodeResult } from './dao/interfaces';

/**
 * Helpers for the technician's "buy the parts" step while there is no parts-catalogue provider:
 * the vehicle as a parts site names it, and the nearby auto-parts stores (Google Places).
 */

/** "Ford Mustang (2024)" → "2024 Ford Mustang": the order a parts site expects (year, make, model). */
export function vehicleSearchText(car: string | null | undefined): string {
    const text = (car ?? '').trim();
    if (!text) return '';
    const match = text.match(/^(.*?)\s*\((\d{4})\)\s*$/);
    return match ? `${match[2]} ${match[1]}`.trim() : text;
}

/**
 * What the VIN says about the vehicle beyond make and model, in the order a parts counter asks for it:
 * trim, engine (size, cylinders, power), drive and transmission. Fields NHTSA left empty are skipped.
 */
export function vehicleSpecs(r: Partial<VinDecodeResult> | null | undefined): string[] {
    if (!r) return [];
    const engine = [
        r.displacementL ? `${Number(r.displacementL)}L` : null,
        r.engineCylinders ? `${r.engineCylinders}-cyl` : null,
        r.engineHP ? `${Math.round(Number(r.engineHP))} hp` : null,
    ].filter(Boolean).join(' ');
    return [r.trim, engine, r.driveType, r.transmissionStyle].map((x) => (x ?? '').toString().trim()).filter(Boolean);
}

/** The same facts as vehicleSpecs, one labelled row each (trim, engine, drive, transmission), so a screen can lay them out as a list. */
export function vehicleSpecRows(r: Partial<VinDecodeResult> | null | undefined): { key: 'trim' | 'engine' | 'drive' | 'transmission'; value: string }[] {
    if (!r) return [];
    const engine = [
        r.displacementL ? `${Number(r.displacementL)}L` : null,
        r.engineCylinders ? `${r.engineCylinders}-cyl` : null,
        r.engineHP ? `${Math.round(Number(r.engineHP))} hp` : null,
    ].filter(Boolean).join(' ');
    const rows = [
        { key: 'trim' as const, value: r.trim },
        { key: 'engine' as const, value: engine },
        { key: 'drive' as const, value: r.driveType },
        { key: 'transmission' as const, value: r.transmissionStyle },
    ];
    return rows.map((x) => ({ key: x.key, value: (x.value ?? '').toString().trim() })).filter((x) => x.value);
}

const EARTH_MILES = 3958.8;

/** Straight-line distance in miles between two coordinates. */
export function distanceMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
    const rad = (d: number) => (d * Math.PI) / 180;
    const dLat = rad(bLat - aLat);
    const dLng = rad(bLng - aLng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_MILES * Math.asin(Math.sqrt(h));
}

export interface NearbyStore {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    distanceMiles: number;
    /** Undefined when Google has no opening hours for it. */
    openNow?: boolean;
    /** ISO time the store closes today (only while it is open). */
    closesAt?: string;
    phone?: string;
}

interface GooglePlace {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    currentOpeningHours?: { openNow?: boolean; nextCloseTime?: string };
    nationalPhoneNumber?: string;
}

const NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const RADIUS_METERS = 16000;
const OVERPASS_URLS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];

/** Maps Google's answer to stores nearest-first. Entries without a position are dropped. */
export function parseNearbyStores(places: GooglePlace[], lat: number, lng: number): NearbyStore[] {
    const stores: NearbyStore[] = [];
    for (const p of places) {
        const latitude = p.location?.latitude;
        const longitude = p.location?.longitude;
        if (latitude === undefined || longitude === undefined || !p.displayName?.text) continue;
        stores.push({
            id: p.id ?? `${latitude},${longitude}`,
            name: p.displayName.text,
            address: p.formattedAddress ?? '',
            latitude,
            longitude,
            distanceMiles: Math.round(distanceMiles(lat, lng, latitude, longitude) * 10) / 10,
            openNow: p.currentOpeningHours?.openNow,
            closesAt: p.currentOpeningHours?.openNow ? p.currentOpeningHours.nextCloseTime : undefined,
            phone: p.nationalPhoneNumber,
        });
    }
    return stores.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/** Auto-parts stores within ~10 miles of a point, nearest first. Empty when the key is missing or Google refuses. */
export async function searchNearbyPartsStores(lat: number, lng: number): Promise<NearbyStore[]> {
    const key = (Constants.expoConfig?.extra as { googlePlacesApiKey?: string } | undefined)?.googlePlacesApiKey;
    if (!key) {
        console.warn('[parts] No Google Places key in this build (GOOGLE_MAPS_IOS_API_KEY): using OpenStreetMap');
        return searchOpenStreetMap(lat, lng);
    }
    const google = await searchGooglePlaces(key, lat, lng);
    return google.length ? google : searchOpenStreetMap(lat, lng);
}

interface OsmElement {
    id: number;
    type: string;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
}

/** Maps OpenStreetMap shops (shop=car_parts) to stores, nearest first. Opening hours are free text there, so openNow is left unknown. */
export function parseOsmStores(elements: OsmElement[], lat: number, lng: number): NearbyStore[] {
    const stores: NearbyStore[] = [];
    for (const e of elements) {
        const latitude = e.lat ?? e.center?.lat;
        const longitude = e.lon ?? e.center?.lon;
        const tags = e.tags ?? {};
        const name = tags.name ?? tags.brand;
        if (latitude === undefined || longitude === undefined || !name) continue;
        const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
        stores.push({
            id: `osm-${e.type}-${e.id}`,
            name,
            address: [street, tags['addr:city'], tags['addr:state']].filter(Boolean).join(', '),
            latitude,
            longitude,
            distanceMiles: Math.round(distanceMiles(lat, lng, latitude, longitude) * 10) / 10,
            phone: tags.phone ?? tags['contact:phone'],
        });
    }
    return stores.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/** Keyless fallback: auto-parts shops from OpenStreetMap around a point. */
async function searchOpenStreetMap(lat: number, lng: number): Promise<NearbyStore[]> {
    const query = `[out:json][timeout:15];nwr["shop"="car_parts"](around:${RADIUS_METERS},${lat},${lng});out center tags 20;`;
    // The public Overpass servers are often at capacity, so a second one is tried.
    for (const url of OVERPASS_URLS) {
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*', 'User-Agent': 'MechanicAssistanceApp/1.0' },
                body: `data=${encodeURIComponent(query)}`,
            });
            if (!res.ok) continue;
            const json = (await res.json()) as { elements?: OsmElement[] };
            return parseOsmStores(json.elements ?? [], lat, lng).slice(0, 8);
        } catch (e) {
            console.warn('[parts] OpenStreetMap search failed', url, e);
        }
    }
    return [];
}

async function searchGooglePlaces(key: string, lat: number, lng: number): Promise<NearbyStore[]> {
    try {
        const res = await fetch(NEARBY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': key,
                // A key restricted to the app (iOS bundle / Android package) only answers when the request says which app it is.
                ...(Platform.OS === 'ios' && Constants.expoConfig?.ios?.bundleIdentifier ? { 'X-Ios-Bundle-Identifier': Constants.expoConfig.ios.bundleIdentifier } : {}),
                ...(Platform.OS === 'android' && Constants.expoConfig?.android?.package ? { 'X-Android-Package': Constants.expoConfig.android.package } : {}),
                'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.currentOpeningHours,places.nationalPhoneNumber',
            },
            body: JSON.stringify({
                includedTypes: ['auto_parts_store'],
                maxResultCount: 8,
                rankPreference: 'DISTANCE',
                locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: RADIUS_METERS } },
            }),
        });
        if (!res.ok) {
            console.warn(`[parts] Places nearby search failed (${res.status}): ${(await res.text().catch(() => '')).slice(0, 200)}`);
            return [];
        }
        const json = (await res.json()) as { places?: GooglePlace[] };
        return parseNearbyStores(json.places ?? [], lat, lng);
    } catch (e) {
        console.warn('[parts] Places nearby search failed', e);
        return [];
    }
}
