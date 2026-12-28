import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AssistanceRequest, LocksmithDetails, LocksmithSituation } from '@/lib/dao/interfaces';
import type { Attachment } from '@/lib/media/attachments';
import { dateFromKey, earliestMinutes, parseMileage } from '@/lib/scheduled/draft';
import type { TowPlace } from '@/lib/towing/draft';

/** The six steps of the locksmith request, in order: vehicle, when, situation, place, details, review. */
export const LOCKSMITH_STEPS = 6;

export const MAX_LOCKSMITH_PHOTOS = 3;

export type LocksmithModality = 'immediate' | 'scheduled';

/** The seven situations the backend accepts (`locksmithDetails.situation`), in the order the owner sees them. */
export const LOCKSMITH_SITUATIONS: LocksmithSituation[] = [
    'locked_inside',
    'all_keys_lost',
    'key_not_working',
    'broken_stuck_key',
    'door_trunk_stuck',
    'copy_replacement',
    'other',
];

/** Situations where someone may be trapped in the vehicle: the owner is told to call 911 first. */
export const LIFE_RISK_SITUATIONS: LocksmithSituation[] = ['locked_inside', 'door_trunk_stuck'];

/** What the owner has entered so far. Local photos are kept out: they cannot be restored. */
export interface LocksmithDraft {
    step: number;
    vehicleId: string | null;
    vehicleName: string;
    mileage: string;
    modality: LocksmithModality;
    /** Scheduled only: the day (`YYYY-MM-DD`) and the start time, minutes from midnight. */
    date: string;
    timeMin: number | null;
    situation: LocksmithSituation | null;
    /** Null until answered: someone trapped in the vehicle. Nothing is assumed. */
    lifeRisk: boolean | null;
    pickup: TowPlace | null;
    notes: string;
    /** The owner confirms they can show proof of ownership (registration or ID) when the locksmith arrives. */
    proofConfirmed: boolean;
}

export function emptyDraft(): LocksmithDraft {
    return {
        step: 1,
        vehicleId: null,
        vehicleName: '',
        mileage: '',
        modality: 'immediate',
        date: '',
        timeMin: null,
        situation: null,
        lifeRisk: null,
        pickup: null,
        notes: '',
        proofConfirmed: false,
    };
}

const hasCoords = (p: TowPlace | null): p is TowPlace => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** The ISO instant of a scheduled request, or undefined while the day or the time is missing. */
export function locksmithDateISO(d: Pick<LocksmithDraft, 'date' | 'timeMin'>): string | undefined {
    if (!d.date || d.timeMin == null) return undefined;
    const day = dateFromKey(d.date);
    day.setHours(Math.floor(d.timeMin / 60), d.timeMin % 60, 0, 0);
    return day.toISOString();
}

/** Whether the step's required inputs are filled in. */
export function stepIsValid(step: number, d: LocksmithDraft, now: Date = new Date()): boolean {
    switch (step) {
        case 1:
            return !!d.vehicleId;
        case 2:
            if (d.modality === 'immediate') return true;
            return !!d.date && d.timeMin != null && d.timeMin >= earliestMinutes(d.date, now);
        case 3:
            return d.situation !== null && d.lifeRisk !== null;
        case 4:
            return hasCoords(d.pickup);
        case 5:
            return d.proofConfirmed;
        default:
            return true;
    }
}

/** The first step whose required inputs are missing, or null when the request is complete. */
export function firstIncompleteStep(d: LocksmithDraft, now: Date = new Date()): number | null {
    for (let step = 1; step < LOCKSMITH_STEPS; step++) {
        if (!stepIsValid(step, d, now)) return step;
    }
    return null;
}

/** The `locksmithDetails` object, with exactly the keys the backend accepts. */
export function buildLocksmithDetails(d: LocksmithDraft): LocksmithDetails {
    return { situation: d.situation ?? 'other', lifeRiskDetected: d.lifeRisk === true };
}

/** Marks an uploaded photo as the proof of ownership, so the locksmith can tell it from the photos of the lock. */
export const OWNERSHIP_PROOF_NOTE = 'ownership_proof';

export function buildLocksmithPayload(args: {
    draft: LocksmithDraft;
    userId: string;
    photos: Attachment[];
    paymentMethodId?: string | null;
    title: string;
}): Partial<AssistanceRequest> {
    const { draft: d, userId, photos, paymentMethodId, title } = args;
    const mileage = parseMileage(d.mileage);
    const date = d.modality === 'scheduled' ? locksmithDateISO(d) : undefined;
    const notes = d.notes.trim();
    return {
        userId,
        title,
        type: 'locksmith',
        assistanceType: 'locksmith',
        vehicleId: d.vehicleId ?? undefined,
        car: d.vehicleName,
        address: d.pickup?.line ?? '',
        locationLat: d.pickup?.lat,
        locationLng: d.pickup?.lng,
        zip: d.pickup?.zip ?? '',
        status: 'pending',
        photos,
        locksmithDetails: buildLocksmithDetails(d),
        ...(notes ? { notes } : {}),
        ...(date ? { date } : {}),
        ...(mileage !== undefined ? { mileage } : {}),
        ...(paymentMethodId ? { paymentMethodId } : {}),
    };
}

/** Whether there is anything worth offering to restore. */
export function hasProgress(d: LocksmithDraft): boolean {
    return d.step > 1 || !!d.vehicleId || d.situation !== null || !!d.pickup || !!d.notes.trim();
}

// ── Draft storage ─────────────────────────────────────────────────────────────

const KEY = 'locksmith.draft.v1';

export async function loadDraft(scope: string): Promise<LocksmithDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(`${KEY}.${scope}`);
        if (!raw) return null;
        return { ...emptyDraft(), ...(JSON.parse(raw) as Partial<LocksmithDraft>) };
    } catch {
        return null;
    }
}

export async function saveDraft(scope: string, draft: LocksmithDraft): Promise<void> {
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

/** A locksmith request, from its list row (`assistanceType`) or its `type`: its quotes screen is the one that waits for it. */
export function isLocksmithRequest(r: { type?: string | null; assistanceType?: string | null } | null | undefined): boolean {
    return r?.assistanceType === 'locksmith' || r?.type === 'locksmith';
}
