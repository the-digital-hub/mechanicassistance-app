import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AssistanceRequest, RequestAvailability } from '@/lib/dao/interfaces';
import type { Attachment } from '@/lib/media/attachments';

/** The five steps of the scheduled-assistance request, in order: vehicle, services, location, availability, review. */
export const SCHEDULED_STEPS = 5;

/** Where the technician goes: a saved address, or wherever the phone is right now. */
export interface ScheduledLocation {
    source: 'saved' | 'current';
    addressId?: string;
    /** "Home", "Work"… or empty. */
    label: string;
    /** Street line shown to the owner and sent as the request's address. */
    line: string;
    lat: number;
    lng: number;
    zip: string;
}

/** Everything the owner has entered so far. Local files (evidence) are kept out: they cannot be restored. */
export interface ScheduledDraft {
    step: number;
    /** Order of the steps this draft was saved with. 2: services come before the location (they decide where it can be). */
    flow: number;
    vehicleId: string | null;
    vehicleName: string;
    mileage: string;
    location: ScheduledLocation | null;
    /** Where the service happens: a mobile technician at the place above, or a repair shop near it. Null until chosen. */
    mode: ServiceMode | null;
    /** Repair shop only: how far from the place shops are invited from. */
    radiusMiles: number;
    /** True when the account holder is the one in the vehicle; the contact fields are then ignored. */
    contactIsOwner: boolean;
    contactFirst: string;
    contactLast: string;
    contactPhone: string;
    /** Catalog `code` of every selected service. */
    services: string[];
    /** Free text the owner adds to one selected service, by catalog `code`. */
    serviceDetails: Record<string, string>;
    /** Free text for something the catalog does not list. */
    customRequest: string;
    /** One day, or a range of days. */
    dateMode: 'exact' | 'range';
    /** Service day (or first day of the range), `YYYY-MM-DD` in the phone's local calendar. */
    date: string;
    /** Last day of the range; empty on an exact date. */
    dateTo: string;
    /** Preferred window, minutes from midnight. */
    fromMin: number | null;
    toMin: number | null;
    symptoms: string;
}

export type ServiceMode = 'onsite' | 'workshop';

/**
 * The modes a catalog service can be done in. The catalog says it with `availableModes`: `home` (a technician comes)
 * and/or `shop` (the owner goes to a repair shop). Missing or empty means both, so an old catalog changes nothing.
 */
export function serviceModes(service: { availableModes?: string[] | null }): ServiceMode[] {
    const raw = service.availableModes ?? [];
    const modes: ServiceMode[] = [];
    if (raw.includes('home')) modes.push('onsite');
    if (raw.includes('shop')) modes.push('workshop');
    return modes.length > 0 ? modes : ['onsite', 'workshop'];
}

/** The service can only be done at a repair shop (it needs a lift, a pit or machinery). */
export function isShopOnly(service: { availableModes?: string[] | null }): boolean {
    const modes = serviceModes(service);
    return modes.length === 1 && modes[0] === 'workshop';
}

/** What the picked services allow: the modes every one of them admits, and the ones that rule a mode out. */
export function modesFor(services: { name: string; availableModes?: string[] | null }[]): {
    allowed: ServiceMode[];
    shopOnly: string[];
    homeOnly: string[];
} {
    const allowed = (['onsite', 'workshop'] as const).filter((m) => services.every((sv) => serviceModes(sv).includes(m)));
    return {
        allowed,
        shopOnly: services.filter((sv) => !serviceModes(sv).includes('onsite')).map((sv) => sv.name),
        homeOnly: services.filter((sv) => !serviceModes(sv).includes('workshop')).map((sv) => sv.name),
    };
}

/** Default and limits of the repair-shop search radius. */
export const DEFAULT_RADIUS_MILES = 25;
export const MIN_RADIUS_MILES = 1;
export const MAX_RADIUS_MILES = 100;

/** Current order of the steps (see `ScheduledDraft.flow`). */
export const FLOW_VERSION = 2;

export function emptyDraft(): ScheduledDraft {
    return {
        step: 1,
        flow: FLOW_VERSION,
        vehicleId: null,
        vehicleName: '',
        mileage: '',
        location: null,
        mode: null,
        radiusMiles: DEFAULT_RADIUS_MILES,
        contactIsOwner: true,
        contactFirst: '',
        contactLast: '',
        contactPhone: '',
        services: [],
        serviceDetails: {},
        customRequest: '',
        dateMode: 'exact',
        date: '',
        dateTo: '',
        fromMin: null,
        toMin: null,
        symptoms: '',
    };
}

/** The backend takes at most this many services in one request. */
export const MAX_SERVICES = 20;
/** The requested start must be at least this far from now (same-day requests). */
export const LEAD_MINUTES = 60;
/** How many days ahead the owner can book, counting today. 8 until the backend confirms it takes a longer window (it was 15: set it back, and the card's badge text in the locales). */
export const DAYS_AHEAD = 15;
export const MAX_EVIDENCE = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const SLOT_FIRST = 6 * 60;
const SLOT_LAST = 21 * 60;
const SLOT_STEP = 30;

/** Selectable times of day, in minutes from midnight (6:00 AM to 9:00 PM, every 30 min). */
export function timeSlots(): number[] {
    const slots: number[] = [];
    for (let m = SLOT_FIRST; m <= SLOT_LAST; m += SLOT_STEP) slots.push(m);
    return slots;
}

/** "1:30 PM". Written by hand so it does not depend on the JS engine's Intl support. */
export function formatMinutes(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const h12 = ((h + 11) % 12) + 1;
    return `${h12}:${m === 0 ? '00' : String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` of a local date. */
export function toDateKey(d: Date): string {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The days the owner can pick: today and the next `DAYS_AHEAD - 1`, as `YYYY-MM-DD`. */
export function bookableDates(now: Date = new Date()): string[] {
    return Array.from({ length: DAYS_AHEAD }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        return toDateKey(d);
    });
}

/** Local `Date` of a `YYYY-MM-DD` key (midnight). */
export function dateFromKey(key: string): Date {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
}

/** Earliest selectable minute on `dateKey`: 0 on a future day, now + lead time today. */
export function earliestMinutes(dateKey: string, now: Date = new Date()): number {
    if (dateKey !== toDateKey(now)) return 0;
    return now.getHours() * 60 + now.getMinutes() + LEAD_MINUTES;
}

/** True when the picked day is today: shorter quote window, offers close an hour before the start. */
export function isSameDay(dateKey: string, now: Date = new Date()): boolean {
    return dateKey === toDateKey(now);
}

/** Digits of the odometer field as a number, or undefined when empty. */
export function parseMileage(raw: string): number | undefined {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return undefined;
    const n = parseInt(digits, 10);
    return Number.isFinite(n) ? n : undefined;
}

/** Whether the step's required inputs are filled in. */
export function stepIsValid(step: number, d: ScheduledDraft, now: Date = new Date()): boolean {
    switch (step) {
        case 1:
            return !!d.vehicleId;
        case 2:
            return d.services.length > 0 && d.services.length <= MAX_SERVICES;
        case 3: {
            // Only a mobile technician meets someone: a repair shop needs no contact at the place.
            const contactOk = d.mode === 'workshop' || d.contactIsOwner || (!!d.contactFirst.trim() && !!d.contactLast.trim() && !!d.contactPhone.trim());
            return !!d.mode && !!d.location && Number.isFinite(d.location.lat) && Number.isFinite(d.location.lng) && contactOk;
        }
        case 4: {
            if (!d.date || d.fromMin == null || d.toMin == null) return false;
            if (d.dateMode === 'range' && (!d.dateTo || d.dateTo < d.date)) return false;
            if (d.toMin <= d.fromMin) return false;
            return d.fromMin >= earliestMinutes(d.date, now);
        }
        default:
            return true;
    }
}

/** The first step whose required inputs are missing, or null when the request is complete. */
export function firstIncompleteStep(d: ScheduledDraft, now: Date = new Date()): number | null {
    for (let step = 1; step < SCHEDULED_STEPS; step++) {
        if (!stepIsValid(step, d, now)) return step;
    }
    return null;
}

/** The ISO instant the request is dated: the service day at the start of the window. */
export function serviceDateISO(d: ScheduledDraft): string | undefined {
    if (!d.date || d.fromMin == null) return undefined;
    const day = dateFromKey(d.date);
    day.setHours(Math.floor(d.fromMin / 60), d.fromMin % 60, 0, 0);
    return day.toISOString();
}

/** Short request title: the first services by name, then "+N". English base names, as mechanics read them. */
export function requestTitle(serviceNames: string[]): string {
    if (serviceNames.length === 0) return 'Scheduled assistance';
    const shown = serviceNames.slice(0, 2).join(', ');
    return serviceNames.length > 2 ? `${shown} +${serviceNames.length - 2}` : shown;
}

const shortDay = (key: string) => dateFromKey(key).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** "Fri, Nov 20" for one day, "Fri, Nov 20 – Sun, Nov 22" for a range. */
export function daysLabel(d: Pick<ScheduledDraft, 'dateMode' | 'date' | 'dateTo'>): string {
    if (!d.date) return '';
    return d.dateMode === 'range' && d.dateTo && d.dateTo !== d.date ? `${shortDay(d.date)} – ${shortDay(d.dateTo)}` : shortDay(d.date);
}

/**
 * The free text mechanics read. The backend has one `notes` field and only one `date`, so the
 * rest of the window (its end, the other days, repair shop or on site) and the owner's own words
 * travel here. `serviceNames` maps a catalog `code` to the English name, for the per-service details.
 */
export function buildNotes(d: ScheduledDraft, serviceNames: Record<string, string> = {}): string {
    const lines: string[] = [];
    if (d.mode === 'workshop') lines.push(`At a repair shop · within ${d.radiusMiles} ${d.radiusMiles === 1 ? 'mile' : 'miles'} of the service address`);
    if (d.fromMin != null && d.toMin != null) {
        // No label: technicians read this line on its own, as "Fri, Nov 20 · 9:00 AM – 12:00 PM".
        const days = daysLabel(d);
        lines.push(`${days ? `${days} · ` : ''}${formatMinutes(d.fromMin)} – ${formatMinutes(d.toMin)}`);
    }
    for (const code of d.services) {
        const text = (d.serviceDetails[code] ?? '').trim();
        if (text) lines.push(`${serviceNames[code] ?? code}: ${text}`);
    }
    if (d.customRequest.trim()) lines.push(`Other request: ${d.customRequest.trim()}`);
    if (d.symptoms.trim()) lines.push(`Symptoms / special requests: ${d.symptoms.trim()}`);
    return lines.join('\n');
}

/** The body of `POST /assistance` for a scheduled request. */
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** The owner's days and hours window as the backend's `availability`; null while the draft has no complete window. */
export function availabilityOf(d: ScheduledDraft): RequestAvailability | null {
    if (!d.date || d.fromMin === null || d.toMin === null) return null;
    const to = d.dateMode === 'range' && d.dateTo ? d.dateTo : d.date;
    let timezone = 'America/New_York';
    try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || timezone;
    } catch {
        /* the default stands */
    }
    return { from: d.date, to, windowStart: hhmm(d.fromMin), windowEnd: hhmm(d.toMin), timezone };
}

export function buildScheduledPayload(args: {
    draft: ScheduledDraft;
    userId: string;
    serviceNames: string[];
    photos: Attachment[];
    paymentMethodId?: string | null;
    /** Catalog `code` → English name, for the per-service details in the notes. */
    serviceNamesByCode?: Record<string, string>;
}): Partial<AssistanceRequest> {
    const { draft: d, userId, serviceNames, photos, paymentMethodId, serviceNamesByCode } = args;
    const onsite = d.mode !== 'workshop';
    const mileage = parseMileage(d.mileage);
    const date = serviceDateISO(d);
    return {
        userId,
        title: requestTitle(serviceNames),
        notes: buildNotes(d, serviceNamesByCode),
        type: 'scheduled',
        assistanceType: 'scheduled',
        vehicleId: d.vehicleId ?? undefined,
        car: d.vehicleName,
        address: d.location?.line ?? '',
        locationLat: d.location?.lat,
        locationLng: d.location?.lng,
        zip: d.location?.zip ?? '',
        status: 'pending',
        photos,
        services: d.services.map((code) => ({ code })),
        // Said as data, not only inside `notes` (MA-684, MA-680): the backend uses them first.
        serviceMode: onsite ? 'home' : 'shop',
        ...(availabilityOf(d) ? { availability: availabilityOf(d) as RequestAvailability } : {}),
        ...(date ? { date } : {}),
        ...(mileage !== undefined ? { mileage } : {}),
        driverIsOwner: onsite ? d.contactIsOwner : true,
        ...(onsite && !d.contactIsOwner && d.contactFirst.trim() ? { driverFirstName: d.contactFirst.trim() } : {}),
        ...(onsite && !d.contactIsOwner && d.contactLast.trim() ? { driverLastName: d.contactLast.trim() } : {}),
        ...(onsite && !d.contactIsOwner && d.contactPhone.trim() ? { driverPhone: d.contactPhone.trim() } : {}),
        ...(paymentMethodId ? { paymentMethodId } : {}),
    };
}

// ── Draft storage ─────────────────────────────────────────────────────────────

const KEY = 'scheduled.draft.v1';

export async function loadDraft(scope: string): Promise<ScheduledDraft | null> {
    try {
        const raw = await AsyncStorage.getItem(`${KEY}.${scope}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<ScheduledDraft>;
        // Merge over the empty draft so a draft saved by an older build still has every field.
        // A draft saved before repair shops existed was always a mobile technician.
        const draft = { ...emptyDraft(), ...parsed, mode: parsed.mode ?? (parsed.location ? 'onsite' : null) };
        // A draft saved before the services moved ahead of the location has those two steps swapped.
        if (parsed.flow !== FLOW_VERSION) {
            draft.flow = FLOW_VERSION;
            if (draft.step === 2) draft.step = 3;
            else if (draft.step === 3) draft.step = 2;
        }
        return draft;
    } catch {
        return null;
    }
}

export async function saveDraft(scope: string, draft: ScheduledDraft): Promise<void> {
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
export function hasProgress(d: ScheduledDraft): boolean {
    return (
        d.step > 1 ||
        !!d.vehicleId ||
        !!d.location ||
        !!d.mode ||
        d.services.length > 0 ||
        !!d.customRequest.trim() ||
        !!d.symptoms.trim()
    );
}

// ── Request again ─────────────────────────────────────────────────────────────

/**
 * Seeds a new draft from an earlier scheduled request: same vehicle, place, contact and services.
 * Date, window, mileage and symptoms are left empty (they must be fresh), so it opens on the
 * availability step. Services keep their catalog codes; the wizard drops any the catalog no
 * longer offers.
 */
export function draftFromRequest(req: {
    vehicleId?: string;
    car?: string;
    address?: string;
    locationLat?: number;
    locationLng?: number;
    zip?: string;
    driverIsOwner?: boolean;
    driverFirstName?: string;
    driverLastName?: string;
    driverPhone?: string;
    services?: { code: string }[];
}): ScheduledDraft {
    const hasPlace = !!req.address && typeof req.locationLat === 'number' && typeof req.locationLng === 'number';
    return {
        ...emptyDraft(),
        step: 4,
        vehicleId: req.vehicleId ?? null,
        vehicleName: req.car ?? '',
        mode: hasPlace ? 'onsite' : null,
        location: hasPlace
            ? { source: 'current', label: '', line: req.address as string, lat: req.locationLat as number, lng: req.locationLng as number, zip: req.zip ?? '' }
            : null,
        contactIsOwner: req.driverIsOwner !== false,
        contactFirst: req.driverFirstName ?? '',
        contactLast: req.driverLastName ?? '',
        contactPhone: req.driverPhone ?? '',
        services: Array.from(new Set((req.services ?? []).map((s) => s.code))).slice(0, MAX_SERVICES),
    };
}

/** The days on one line and the hours under them ("Fri, Nov 20 – Sun, Nov 22" / "12:30 PM – 4:30 PM"), the way the review and the sent screens show the window. */
export function windowText(draft: ScheduledDraft, now: Date, todayLabel: string): string {
    const days = draft.date ? daysLabel(draft) : '—';
    const today = draft.dateMode === 'exact' && draft.date && isSameDay(draft.date, now) ? ` (${todayLabel})` : '';
    const hours = draft.fromMin != null && draft.toMin != null ? `\n${formatMinutes(draft.fromMin)} – ${formatMinutes(draft.toMin)}` : '';
    return `${days}${today}${hours}`;
}

/** The vehicle and, under it, its mileage with thousands separators ("118,500 mi"). */
export function vehicleText(name: string, mileage: string): string {
    const miles = parseInt(String(mileage).replace(/\D/g, ''), 10);
    return Number.isFinite(miles) && miles > 0 ? `${name}\n${miles.toLocaleString('en-US')} mi` : name;
}
