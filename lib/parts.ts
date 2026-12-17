import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { VinDecodeResult } from './dao/interfaces';
import { yearFirst } from './vehicleText';

/**
 * Helpers for the technician's "buy the parts" step while there is no parts-catalogue provider:
 * the vehicle as a parts site names it, and the nearby auto-parts stores (Google Places).
 */

/**
 * When on, "Send approval" creates a real parts request the owner approves and pays (docs/backend-parts-approval-request.md, MA-689).
 * Off: the approval is simulated on the phone. On since 2026-12-09: the backend is deployed and tested (MA-689).
 */
export const PARTS_APPROVAL_LIVE = true;

/**
 * When on, "Find part #" asks the backend (POST /api/parts/search, docs/backend-parts-lookup-request.md). Off: the action is only
 * offered in development builds, with a simulated answer. On since 2026-12-10: the eBay source is live in production (MA-690).
 */
export const PARTS_LOOKUP_LIVE = true;

/** "Ford Mustang (2024)" → "2024 Ford Mustang": the order a parts site expects (year, make, model). */
export function vehicleSearchText(car: string | null | undefined): string {
    const text = (car ?? '').trim();
    if (!text) return '';
    const match = text.match(/^(.*?)\s*\((\d{4})\)\s*$/);
    return match ? `${match[2]} ${match[1]}`.trim() : text;
}

/** The vehicle as the app writes it everywhere: "2024 Ford Mustang" ("Ford Mustang (2024)" is turned around). */
export function vehicleDisplayText(car: string | null | undefined): string {
    return yearFirst(car);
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

/** The facts the owner saved with the vehicle (GET /api/assistance/:id), in the shape the VIN decode uses; null when it has none. */
export function savedVehicleSpecs(v: { year?: number | string | null; trim?: string | null; bodyClass?: string | null; driveType?: string | null; transmissionStyle?: string | null; displacementL?: number | null; engineCylinders?: number | null; engineHp?: number | null } | null | undefined): Partial<VinDecodeResult> | null {
    if (!v) return null;
    const r: Partial<VinDecodeResult> = {
        trim: v.trim ?? null, bodyClass: v.bodyClass ?? null, driveType: v.driveType ?? null, transmissionStyle: v.transmissionStyle ?? null,
        displacementL: v.displacementL ?? null, engineCylinders: v.engineCylinders ?? null, engineHP: v.engineHp ?? null,
    };
    return vehicleSpecs(r).length > 0 ? r : null;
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

/** The kind of shop that sells a part: a general auto-parts store, a tire shop or a battery store. */
export type StoreKind = 'parts' | 'tires' | 'battery';

/** Which kind of shop a part is bought at, from its name in English or Spanish (a part typed by hand has no id to go by). */
export function storeKindOf(label: string): StoreKind {
    const l = label.toLowerCase();
    if (/\b(tires?|tyres?|llantas?|neum[aá]ticos?|gomas?)\b/.test(l)) return 'tires';
    if (/\b(batter(y|ies)|bater[ií]as?|acumulador)\b/.test(l) && !/cable|terminal|borne/.test(l)) return 'battery';
    return 'parts';
}

/** The kinds of shop the selected parts need, without repeats. No parts yet: the general auto-parts store. */
export function storeKindsFor(labels: string[]): StoreKind[] {
    const kinds = new Set<StoreKind>(labels.map(storeKindOf));
    return kinds.size ? Array.from(kinds) : ['parts'];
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
    /** The week's opening hours as Google words them, Monday first ("Monday: 8:00 AM – 9:00 PM"). */
    hours?: string[];
    /** Which kind of shop it was found as (a tire shop for the tires on the list). */
    kind?: StoreKind;
    phone?: string;
}

interface GooglePlace {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    currentOpeningHours?: { openNow?: boolean; nextCloseTime?: string; weekdayDescriptions?: string[] };
    nationalPhoneNumber?: string;
}

/**
 * The order stores are listed in. "openFirst" (the default): the ones open now first, then those whose hours are unknown, then the closed
 * ones, each group A to Z. "closest": by distance.
 */
export function sortStores(stores: NearbyStore[], sort: 'openFirst' | 'closest'): NearbyStore[] {
    const rank = (n: NearbyStore) => (n.openNow === true ? 0 : n.openNow === undefined ? 1 : 2);
    return [...stores].sort((a, b) => (sort === 'closest' ? a.distanceMiles - b.distanceMiles : rank(a) - rank(b) || a.name.localeCompare(b.name) || a.distanceMiles - b.distanceMiles));
}

/** Today's hours out of the week's list ("8:00 AM – 9:00 PM", "Closed"), or null when the store has none. The list starts on Monday. */
export function todayHours(hours: string[] | undefined, now: Date = new Date()): string | null {
    const line = hours?.[(now.getDay() + 6) % 7];
    if (!line) return null;
    const i = line.indexOf(':');
    return (i >= 0 ? line.slice(i + 1) : line).trim() || null;
}

const NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const RADIUS_METERS = 16000;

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
            hours: p.currentOpeningHours?.weekdayDescriptions,
            phone: p.nationalPhoneNumber,
        });
    }
    return stores.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/** A store the technician names (Google's own search around the job address), nearest first. Empty when the key is missing or Google refuses. */
export async function searchStoreByName(lat: number, lng: number, query: string): Promise<NearbyStore[]> {
    const key = (Constants.expoConfig?.extra as { googlePlacesApiKey?: string } | undefined)?.googlePlacesApiKey;
    const text = query.trim();
    if (!key || !text) return [];
    return searchGoogleText(key, text, lat, lng);
}

/** Auto-parts stores within ~10 miles of a point, nearest first. Empty when the key is missing or Google refuses. */
export async function searchNearbyPartsStores(lat: number, lng: number, kinds: StoreKind[] = ['parts']): Promise<NearbyStore[]> {
    const key = (Constants.expoConfig?.extra as { googlePlacesApiKey?: string } | undefined)?.googlePlacesApiKey;
    const wanted = kinds.length ? kinds : (['parts'] as StoreKind[]);
    const byKind = await Promise.all(wanted.map(async (kind): Promise<NearbyStore[]> => {
        if (kind !== 'parts') {
            // Tire shops and battery stores are found by what they are called, as Google's own search does: the place type is too loose for them.
            if (!key) return [];
            const named = await searchGoogleText(key, KIND_QUERY[kind], lat, lng);
            // The auto-parts chains (O'Reilly, AutoZone, Advance) sell batteries too and are often the closest, but a search by name does not rank them.
            const chains = kind === 'battery' ? await searchGooglePlaces(key, lat, lng).catch(() => []) : [];
            return [...named, ...chains].map((x) => ({ ...x, kind }));
        }
        if (!key) {
            console.warn('[parts] No Google Places key in this build (GOOGLE_MAPS_IOS_API_KEY): using OpenStreetMap');
            return searchOpenStreetMap(lat, lng);
        }
        const google = await searchGooglePlaces(key, lat, lng);
        return google.length ? google : searchOpenStreetMap(lat, lng);
    }));
    // The same shop can answer for two kinds: it keeps the first.
    const seen = new Set<string>();
    return byKind.flat().filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))).sort((a, b) => a.distanceMiles - b.distanceMiles);
}

interface PhotonFeature {
    geometry?: { coordinates?: [number, number] };
    properties?: { osm_id?: number; osm_type?: string; name?: string; housenumber?: string; street?: string; city?: string; state?: string };
}

/** Maps Photon (OpenStreetMap) shops to stores, nearest first. OSM has no live opening hours, so openNow is left unknown. */
export function parsePhotonStores(features: PhotonFeature[], lat: number, lng: number): NearbyStore[] {
    const stores: NearbyStore[] = [];
    for (const f of features) {
        const [longitude, latitude] = f.geometry?.coordinates ?? [];
        const p = f.properties ?? {};
        if (latitude === undefined || longitude === undefined || !p.name) continue;
        const street = [p.housenumber, p.street].filter(Boolean).join(' ');
        stores.push({
            id: `osm-${p.osm_type ?? ''}-${p.osm_id ?? `${latitude},${longitude}`}`,
            name: p.name,
            address: [street, p.city, p.state].filter(Boolean).join(', '),
            latitude,
            longitude,
            distanceMiles: Math.round(distanceMiles(lat, lng, latitude, longitude) * 10) / 10,
        });
    }
    return stores.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

const OSM_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function osmDaySet(spec: string): Set<number> | null {
    const out = new Set<number>();
    if (!spec) { for (let d = 0; d < 7; d++) out.add(d); return out; }
    for (const part of spec.split(',')) {
        const [a, b] = part.trim().split('-');
        const from = OSM_DAYS.indexOf(a);
        const to = b ? OSM_DAYS.indexOf(b) : from;
        if (from < 0 || to < 0) return null;
        for (let d = from; ; d = (d + 1) % 7) { out.add(d); if (d === to) break; }
    }
    return out;
}

/**
 * Whether a shop is open now and until when, from an OpenStreetMap `opening_hours` text such as
 * "Mo-Sa 07:30-22:00; Su 08:00-20:00" or "24/7". Only these plain forms are understood; anything else gives undefined.
 */
export function openNowFromOsmHours(text: string | undefined, now: Date = new Date()): { openNow: boolean; closesAt?: string } | undefined {
    const hours = (text ?? '').trim();
    if (!hours) return undefined;
    if (hours === '24/7') return { openNow: true };
    const perDay: (string[] | null)[] = [null, null, null, null, null, null, null];
    for (const rule of hours.split(';')) {
        const m = rule.trim().match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?(?:,\s*)?)*)\s*(off|\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*)$/);
        if (!m) return undefined;
        const days = osmDaySet(m[1].replace(/\s/g, ''));
        if (!days) return undefined;
        const times = m[2] === 'off' ? [] : m[2].split(',').map((x) => x.trim());
        days.forEach((d) => { perDay[d] = times; });
    }
    const minutes = now.getHours() * 60 + now.getMinutes();
    for (const range of perDay[now.getDay()] ?? []) {
        const [o, c] = range.split('-').map((t) => { const [h, mi] = t.split(':').map(Number); return h * 60 + mi; });
        const close = c <= o ? c + 24 * 60 : c; // closes after midnight
        if (minutes >= o && minutes < close) {
            const at = new Date(now);
            at.setHours(0, 0, 0, 0);
            at.setMinutes(close);
            return { openNow: true, closesAt: at.toISOString() };
        }
    }
    return { openNow: false };
}

/** Adds phone and opening hours to OpenStreetMap stores (Nominatim keeps those tags). Stores it knows nothing more about stay as they are. */
async function enrichOsmStores(stores: NearbyStore[]): Promise<NearbyStore[]> {
    const ids = stores.map((x) => x.id.match(/^osm-([NWR])-(\d+)$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => `${m[1]}${m[2]}`);
    if (!ids.length) return stores;
    try {
        const res = await fetch(`https://nominatim.openstreetmap.org/lookup?osm_ids=${ids.join(',')}&extratags=1&format=json`, { headers: { 'User-Agent': 'MechanicAssistanceApp/1.0' } });
        if (!res.ok) return stores;
        const rows = (await res.json()) as { osm_type?: string; osm_id?: number; extratags?: Record<string, string> | null }[];
        const tagsById = new Map(rows.map((r) => [`osm-${(r.osm_type ?? '')[0]?.toUpperCase()}-${r.osm_id}`, r.extratags ?? {}]));
        return stores.map((x) => {
            const tags = tagsById.get(x.id);
            if (!tags) return x;
            const open = openNowFromOsmHours(tags.opening_hours);
            return { ...x, phone: tags.phone ?? tags['contact:phone'] ?? x.phone, openNow: open?.openNow ?? x.openNow, closesAt: open?.closesAt ?? x.closesAt };
        });
    } catch {
        return stores;
    }
}

/** Keyless fallback: auto-parts shops (OpenStreetMap, through Photon) around a point. */
async function searchOpenStreetMap(lat: number, lng: number): Promise<NearbyStore[]> {
    try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent('auto parts')}&lat=${lat}&lon=${lng}&osm_tag=shop:car_parts&limit=15`);
        if (!res.ok) return [];
        const json = (await res.json()) as { features?: PhotonFeature[] };
        // Photon ranks by relevance with a bias to the point; keep the ones within the search radius.
        const near = parsePhotonStores(json.features ?? [], lat, lng).filter((x) => x.distanceMiles <= RADIUS_METERS / 1609.34).slice(0, 8);
        return enrichOsmStores(near);
    } catch (e) {
        console.warn('[parts] OpenStreetMap search failed', e);
        return [];
    }
}

const KIND_QUERY: Record<Exclude<StoreKind, 'parts'>, string> = { tires: 'tire shop', battery: 'car battery store' };

/** Google's headers for a key that may be restricted to this app (iOS bundle / Android package). */
function googleHeaders(key: string, fieldMask: string): Record<string, string> {
    return {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        ...(Platform.OS === 'ios' && Constants.expoConfig?.ios?.bundleIdentifier ? { 'X-Ios-Bundle-Identifier': Constants.expoConfig.ios.bundleIdentifier } : {}),
        ...(Platform.OS === 'android' && Constants.expoConfig?.android?.package ? { 'X-Android-Package': Constants.expoConfig.android.package } : {}),
        'X-Goog-FieldMask': fieldMask,
    };
}

const PLACE_FIELDS = 'places.id,places.displayName,places.formattedAddress,places.location,places.currentOpeningHours,places.nationalPhoneNumber';

async function searchGoogleText(key: string, query: string, lat: number, lng: number): Promise<NearbyStore[]> {
    try {
        const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
            method: 'POST',
            headers: googleHeaders(key, PLACE_FIELDS),
            body: JSON.stringify({ textQuery: query, maxResultCount: 8, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: RADIUS_METERS } } }),
        });
        if (!res.ok) {
            console.warn(`[parts] Places text search failed (${res.status}): ${(await res.text().catch(() => '')).slice(0, 200)}`);
            return [];
        }
        const json = (await res.json()) as { places?: GooglePlace[] };
        return parseNearbyStores(json.places ?? [], lat, lng);
    } catch (e) {
        console.warn('[parts] Places text search failed', e);
        return [];
    }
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

/**
 * When on, the owner of a tow or a locksmith job approves or declines a price change the provider proposed (`POST /assistance/:id/scope-changes/:id/approve|reject`,
 * `assistance_update` with `reason: scope_change_*`). The backend is in production (MA-728).
 */
export const SCOPE_CHANGE_LIVE = true;
