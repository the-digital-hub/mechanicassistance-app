import Constants from 'expo-constants';

/**
 * Helpers for the technician's "buy the parts" step while there is no parts-catalogue provider:
 * the exact search text for a part on a given vehicle, links that open that search in the usual
 * shops and Google Shopping, and the nearby auto-parts stores (Google Places).
 */

/** "Ford Mustang (2024)" → "2024 Ford Mustang": the order a parts site expects (year, make, model). */
export function vehicleSearchText(car: string | null | undefined): string {
    const text = (car ?? '').trim();
    if (!text) return '';
    const match = text.match(/^(.*?)\s*\((\d{4})\)\s*$/);
    return match ? `${match[2]} ${match[1]}`.trim() : text;
}

/** What to type in a search box: the vehicle and the part, e.g. "2024 Ford Mustang brake pads". */
export function partSearchQuery(car: string | null | undefined, part: string): string {
    return [vehicleSearchText(car), part.trim()].filter(Boolean).join(' ');
}

export interface PartSearchLink {
    id: 'google' | 'autozone' | 'oreilly' | 'napa' | 'amazon';
    label: string;
    url: string;
}

/** The same search opened on Google Shopping and on the shops the technician is likely to visit. */
export function partSearchLinks(car: string | null | undefined, part: string): PartSearchLink[] {
    const q = encodeURIComponent(partSearchQuery(car, part));
    return [
        { id: 'google', label: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${q}` },
        { id: 'autozone', label: 'AutoZone', url: `https://www.autozone.com/searchresult?searchText=${q}` },
        { id: 'oreilly', label: "O'Reilly", url: `https://www.oreillyauto.com/search?q=${q}` },
        { id: 'napa', label: 'NAPA', url: `https://www.napaonline.com/en/search?text=${q}` },
        { id: 'amazon', label: 'Amazon', url: `https://www.amazon.com/s?k=${q}` },
    ];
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
    if (!key) return [];
    try {
        const res = await fetch(NEARBY_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': key,
                'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.currentOpeningHours,places.nationalPhoneNumber',
            },
            body: JSON.stringify({
                includedTypes: ['auto_parts_store'],
                maxResultCount: 8,
                rankPreference: 'DISTANCE',
                locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: RADIUS_METERS } },
            }),
        });
        if (!res.ok) return [];
        const json = (await res.json()) as { places?: GooglePlace[] };
        return parseNearbyStores(json.places ?? [], lat, lng);
    } catch {
        return [];
    }
}
