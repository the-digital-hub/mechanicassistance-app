import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AssistanceRequest } from '@/lib/dao/interfaces';
import type { Attachment } from '@/lib/media/attachments';
import {
    availabilityOf,
    buildNotes,
    emptyDraft,
    parseMileage,
    serviceDateISO,
    stepIsValid as scheduledStepIsValid,
    type ScheduledDraft,
} from '@/lib/scheduled/draft';
import { formatTireSize, parseTireSize } from '@/lib/vehicleTires';
import { needsSupply, needsTriage, needsWheels, type Wheel } from '@/lib/tires/catalog';

/** Vehicle, services, tires, location, availability, review. */
export const TIRE_STEPS = 6;
export const TIRE_MAX_EVIDENCE = 4;

/**
 * A Repair Shop request (same vehicle, location, radius, contact and availability) plus what
 * a Tire Center needs to quote.
 */
export interface TireDraft extends ScheduledDraft {
    frontSize: string;
    rearSize: string;
    sizesUnknown: boolean;
    wheels: Wheel[];
    wheelsUnknown: boolean;
    condition: 'new' | 'used' | 'not_sure' | null;
    brand: string;
    mobility: 'movable' | 'immobile' | 'unknown' | null;
    safety: 'safe' | 'unsafe' | 'unknown' | null;
}

export function emptyTireDraft(): TireDraft {
    return {
        ...emptyDraft(),
        frontSize: '',
        rearSize: '',
        sizesUnknown: false,
        wheels: [],
        wheelsUnknown: false,
        condition: null,
        brand: '',
        mobility: null,
        safety: null,
    };
}

/** "225/50R17", "" when empty, null when what was typed is not a tire size. */
export function normalizeTireSize(raw: string): string | null {
    if (!raw.trim()) return '';
    return formatTireSize(parseTireSize(raw));
}

export function tireStepIsValid(step: number, d: TireDraft, now: Date = new Date()): boolean {
    switch (step) {
        case 1:
        case 2:
            return scheduledStepIsValid(step, d, now);
        case 3: {
            const sizesOk = d.sizesUnknown || (normalizeTireSize(d.frontSize) !== null && normalizeTireSize(d.rearSize) !== null);
            const wheelsOk = !needsWheels(d.services) || d.wheelsUnknown || d.wheels.length > 0;
            return sizesOk && wheelsOk;
        }
        // Location and availability follow the Repair Shop rules, one step later.
        case 4:
        case 5:
            return scheduledStepIsValid(step - 1, d, now);
        default:
            return true;
    }
}

export function firstIncompleteTireStep(d: TireDraft, now: Date = new Date()): number | null {
    for (let step = 1; step < TIRE_STEPS; step++) {
        if (!tireStepIsValid(step, d, now)) return step;
    }
    return null;
}

/** The body of `POST /assistance`, as frozen in MA-TIRECENTER-012C §5.2 (`tireDetails` 2.2.0). */
export function buildTirePayload(args: {
    draft: TireDraft;
    userId: string;
    /** English names of the selected services, for the request title. */
    serviceNames: string[];
    photos: Attachment[];
    paymentMethodId?: string | null;
    spareTire?: string | null;
}) {
    const { draft: d, userId, serviceNames, photos, paymentMethodId, spareTire } = args;
    const onsite = d.mode !== 'workshop';
    const fulfillment = onsite ? 'scheduled_mobile' : 'scheduled_in_shop';
    const availability = availabilityOf(d);
    const mileage = parseMileage(d.mileage);
    const date = serviceDateISO(d);
    const supply = needsSupply(d.services);
    const triage = needsTriage(d.services);
    const wheels = needsWheels(d.services) && !d.wheelsUnknown ? d.wheels : [];
    const title = serviceNames.length > 1 ? `${serviceNames[0]} (+${serviceNames.length - 1})` : (serviceNames[0] ?? 'Tire Center');
    // The Repair Shop notes (radius, window, symptoms); the per-service texts and "other" are not used here.
    const notes = buildNotes({ ...d, services: [], customRequest: '' });

    const contact = onsite && !d.contactIsOwner;
    const payload = {
        userId,
        assistanceType: 'tires',
        type: 'tires' as const,
        status: 'pending' as const,
        modality: fulfillment,
        title,
        notes,
        vehicleId: d.vehicleId ?? undefined,
        car: d.vehicleName,
        address: d.location?.line ?? '',
        zip: d.location?.zip ?? '',
        locationLat: d.location?.lat,
        locationLng: d.location?.lng,
        photos,
        ...(date ? { date } : {}),
        ...(availability
            ? {
                  availabilityMode: d.dateMode,
                  scheduledDate: availability.from,
                  scheduledDateStart: availability.from,
                  scheduledDateEnd: availability.to,
                  scheduledTimeStart: availability.windowStart,
                  scheduledTimeEnd: availability.windowEnd,
                  timezone: availability.timezone,
              }
            : {}),
        ...(mileage !== undefined ? { mileage } : {}),
        driverIsOwner: !contact,
        ...(contact ? { driverFirstName: d.contactFirst.trim(), driverLastName: d.contactLast.trim(), driverPhone: d.contactPhone.trim() } : {}),
        ...(paymentMethodId ? { paymentMethodId } : {}),
        tireDetails: {
            schemaVersion: '2.2.0',
            serviceModality: 'scheduled',
            fulfillmentLocation: fulfillment,
            requestedServices: d.services,
            axleConfigurationId: 'passenger_2_axle_4_wheel',
            selectedWheels: wheels,
            wheelsUnknown: needsWheels(d.services) && d.wheelsUnknown,
            tireQuantity: wheels.length || null,
            // Never guessed: what the owner does not know travels as unknown.
            frontTireSize: d.sizesUnknown ? null : normalizeTireSize(d.frontSize) || null,
            rearTireSize: d.sizesUnknown ? null : normalizeTireSize(d.rearSize) || null,
            tireSizesUnknown: d.sizesUnknown || (!d.frontSize.trim() && !d.rearSize.trim()),
            conditionPreference: supply ? (d.condition ?? 'not_sure') : null,
            brandPreference: supply ? d.brand.trim() || null : null,
            observableState: null,
            vehicleMobility: triage ? d.mobility : null,
            safetyStatus: triage ? d.safety : null,
            spareTireKnowledge: null,
            vehicleRecordedSpare: spareTire ?? null,
        },
    };
    return payload satisfies Partial<AssistanceRequest> & Record<string, unknown>;
}

// ── Draft storage ─────────────────────────────────────────────────────────────

const KEY = 'tires.draft.v1';

export async function loadTireDraft(scope: string): Promise<TireDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(`${KEY}.${scope}`);
        return raw ? { ...emptyTireDraft(), ...(JSON.parse(raw) as Partial<TireDraft>) } : null;
    } catch {
        return null;
    }
}

export async function saveTireDraft(scope: string, draft: TireDraft): Promise<void> {
    try {
        await AsyncStorage.setItem(`${KEY}.${scope}`, JSON.stringify(draft));
    } catch {
        // A draft that cannot be saved just is not restored.
    }
}

export async function clearTireDraft(scope: string): Promise<void> {
    try {
        await AsyncStorage.removeItem(`${KEY}.${scope}`);
    } catch {
        // Nothing to do.
    }
}
