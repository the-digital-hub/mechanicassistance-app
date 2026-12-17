import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AssistanceRequest, TowingDetails } from '@/lib/dao/interfaces';
import type { Attachment } from '@/lib/media/attachments';
import { dateFromKey, earliestMinutes, parseMileage } from '@/lib/scheduled/draft';

/** The four steps of the towing request, in order: vehicle and when, places, the seven questions, review. */
export const TOWING_STEPS = 5;

export const MAX_TOW_PHOTOS = 3;

export type TowModality = 'immediate' | 'scheduled';

/** The seven answers the tow provider needs (the official `TowingDetailsDto` keys). */
export const TRIAGE_KEYS = [
    'canMove',
    'canShiftToNeutral',
    'wheelsLocked',
    'hasHeightRestriction',
    'needsWinch',
    'isRolledOver',
    'keysAvailable',
] as const;
export type TriageKey = (typeof TRIAGE_KEYS)[number];

/** A place on the map: where the vehicle is, or where it goes. */
export interface TowPlace {
    source: 'saved' | 'current' | 'search';
    /** The whole line shown to the owner and sent as the address. */
    line: string;
    lat: number;
    lng: number;
    zip: string;
    city: string;
    state: string;
}

/** Everything the owner has entered so far. Local photos are kept out: they cannot be restored. */
export interface TowingDraft {
    step: number;
    vehicleId: string | null;
    vehicleName: string;
    /** Optional: it never blocks a tow. */
    mileage: string;
    modality: TowModality;
    /** Scheduled only: the day (`YYYY-MM-DD`) and the start time, minutes from midnight. */
    date: string;
    timeMin: number | null;
    pickup: TowPlace | null;
    /** Null until the owner answers: "I know where" (false) or "decide on scene" (true). */
    destinationTBD: boolean | null;
    destination: TowPlace | null;
    /** Null until answered: nothing is assumed. */
    triage: Record<TriageKey, boolean | null>;
    notes: string;
}

export function emptyTriage(): Record<TriageKey, boolean | null> {
    return { canMove: null, canShiftToNeutral: null, wheelsLocked: null, hasHeightRestriction: null, needsWinch: null, isRolledOver: null, keysAvailable: null };
}

export function emptyDraft(): TowingDraft {
    return {
        step: 1,
        vehicleId: null,
        vehicleName: '',
        mileage: '',
        modality: 'immediate',
        date: '',
        timeMin: null,
        pickup: null,
        destinationTBD: null,
        destination: null,
        triage: emptyTriage(),
        notes: '',
    };
}

const hasCoords = (p: TowPlace | null): p is TowPlace => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** The ISO instant of a scheduled tow, or undefined while the day or the time is missing. */
export function towDateISO(d: Pick<TowingDraft, 'date' | 'timeMin'>): string | undefined {
    if (!d.date || d.timeMin == null) return undefined;
    const day = dateFromKey(d.date);
    day.setHours(Math.floor(d.timeMin / 60), d.timeMin % 60, 0, 0);
    return day.toISOString();
}

/** Whether the step's required inputs are filled in. */
export function stepIsValid(step: number, d: TowingDraft, now: Date = new Date()): boolean {
    switch (step) {
        case 1:
            return !!d.vehicleId;
        case 2:
            if (d.modality === 'immediate') return true;
            return !!d.date && d.timeMin != null && d.timeMin >= earliestMinutes(d.date, now);
        case 3:
            // The pickup and the destination are both required: a tow is quoted by the miles between them (a draft saved with "I don't know it yet" must pick one).
            return hasCoords(d.pickup) && hasCoords(d.destination);
        case 4:
            return TRIAGE_KEYS.every((k) => d.triage[k] !== null);
        default:
            return true;
    }
}

/** The first step whose required inputs are missing, or null when the request is complete. */
export function firstIncompleteStep(d: TowingDraft, now: Date = new Date()): number | null {
    for (let step = 1; step < TOWING_STEPS; step++) {
        if (!stepIsValid(step, d, now)) return step;
    }
    return null;
}

/** The `towingDetails` object, with exactly the keys the backend accepts. Unanswered questions are never sent as `false`. */
export function buildTowingDetails(d: TowingDraft): TowingDetails {
    const answers = Object.fromEntries(TRIAGE_KEYS.map((k) => [k, d.triage[k] === true])) as Record<TriageKey, boolean>;
    const dest = d.destination;
    return {
        ...answers,
        // The destination is always known now; the flag stays for the backend's shape (older requests carry it as true).
        destinationTBD: false,
        ...(dest
            ? {
                  destinationAddress: dest.line,
                  destinationCity: dest.city || undefined,
                  destinationState: dest.state || undefined,
                  destinationZip: dest.zip || undefined,
                  destinationLat: dest.lat,
                  destinationLng: dest.lng,
              }
            : {}),
    };
}

export function buildTowingPayload(args: {
    draft: TowingDraft;
    userId: string;
    photos: Attachment[];
    paymentMethodId?: string | null;
    title: string;
}): Partial<AssistanceRequest> {
    const { draft: d, userId, photos, paymentMethodId, title } = args;
    const mileage = parseMileage(d.mileage);
    const date = d.modality === 'scheduled' ? towDateISO(d) : undefined;
    const notes = d.notes.trim();
    return {
        userId,
        title,
        type: 'towing',
        assistanceType: 'towing',
        vehicleId: d.vehicleId ?? undefined,
        car: d.vehicleName,
        address: d.pickup?.line ?? '',
        locationLat: d.pickup?.lat,
        locationLng: d.pickup?.lng,
        zip: d.pickup?.zip ?? '',
        status: 'pending',
        photos,
        towingDetails: buildTowingDetails(d),
        ...(notes ? { notes } : {}),
        ...(date ? { date } : {}),
        ...(mileage !== undefined ? { mileage } : {}),
        ...(paymentMethodId ? { paymentMethodId } : {}),
    };
}

// ── Draft storage ─────────────────────────────────────────────────────────────

const KEY = 'towing.draft.v2';

export async function loadDraft(scope: string): Promise<TowingDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(`${KEY}.${scope}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<TowingDraft>;
        // Merge over the empty draft so a draft saved by an older build still has every field.
        return { ...emptyDraft(), ...parsed, triage: { ...emptyTriage(), ...(parsed.triage ?? {}) } };
    } catch {
        return null;
    }
}

export async function saveDraft(scope: string, draft: TowingDraft): Promise<void> {
    try {
        await AsyncStorage.setItem(`${KEY}.${scope}`, JSON.stringify(draft));
    } catch {
        // A draft that cannot be saved just is not restored.
    }
}

export async function clearDraft(scope: string): Promise<void> {
    try {
        await AsyncStorage.removeItem(`${KEY}.${scope}`);
    } catch {
        // Nothing to do.
    }
}

/** True when the owner has entered something worth restoring. */
export function hasProgress(d: TowingDraft): boolean {
    return d.step > 1 || !!d.vehicleId || !!d.pickup || !!d.destination || TRIAGE_KEYS.some((k) => d.triage[k] !== null) || !!d.notes.trim();
}

/**
 * `towingDetails` as the API hands it back: an object, or a JSON string; `destinationTbd` and `destinationTBD` both appear.
 * Anything unreadable is null.
 */
export function parseTowingDetails(raw: unknown): (TowingDetails & { recommendedTruckType?: string; routeDistanceKm?: number; routeEtaMinutes?: number }) | null {
    let value: unknown = raw;
    if (typeof raw === 'string') {
        try {
            value = JSON.parse(raw);
        } catch {
            return null;
        }
    }
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, unknown>;
    const tbd = v.destinationTBD ?? v.destinationTbd;
    return { ...(v as object), destinationTBD: tbd === true } as TowingDetails & { recommendedTruckType?: string };
}
