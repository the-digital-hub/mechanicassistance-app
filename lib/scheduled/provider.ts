import type { AssistanceRequest, MarketplaceRequest, OfferInput, RequestAvailability } from '@/lib/dao/interfaces';
import { replyDeadline } from '@/lib/scheduled/quotes';

/** Providers need at least this many characters in the quote's description. */
export const MIN_DESCRIPTION = 10;

/** What the feed answers when the provider cannot see requests yet; each one gets its own message. */
export type FeedProblem =
    | 'notProvider'
    | 'identityPending'
    | 'suspended'
    | 'notEnabled'
    | 'baseLocationMissing'
    | 'noCategories'
    | 'generic';

export function feedProblem(code: string | undefined): FeedProblem {
    switch (code) {
        case 'not_a_provider': return 'notProvider';
        case 'marketplace_identity_pending':
        case 'VERIFICATION_REQUIRED': return 'identityPending';
        case 'marketplace_suspended': return 'suspended';
        case 'marketplace_not_enabled': return 'notEnabled';
        case 'marketplace_base_location_missing': return 'baseLocationMissing';
        case 'marketplace_no_categories': return 'noCategories';
        default: return 'generic';
    }
}

/** "Toyota Corolla (2021)": make, model and the year in parentheses, skipping whatever is missing. */
export function vehicleLabel(m: MarketplaceRequest): string {
    const v = m.vehicle;
    const has = (x: unknown) => x !== undefined && x !== null && x !== '';
    const name = [v?.make, v?.model].filter(has).join(' ');
    return has(v?.year) ? (name ? `${name} (${v?.year})` : String(v?.year)) : name;
}

/** "3.2 mi away", or empty when the distance is unknown. */
export function distanceLabel(miles: number | null | undefined): string {
    if (miles === null || miles === undefined || !Number.isFinite(miles)) return '';
    return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
}

/** Requests made before the label was dropped: "Preferred window: 9 AM – 12 PM" becomes "Fri, Nov 20 · 9 AM – 12 PM". */
export function notesWithDay(notes: string | null | undefined, date: string | null | undefined): string | undefined {
    if (!notes) return undefined;
    notes = normalizeAvailabilityLines(notes);
    const d = calendarDate(date);
    const day = d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : null;
    return notes.replace(/^Preferred window: (?:\w{3}, \w{3} \d+, )?/m, day ? `${day} · ` : '');
}

/**
 * The day a request is dated, as a local calendar date. A date with no time (or midnight UTC, which is how a bare day is read) names a
 * day, not an instant: read as an instant it lands on the evening before in the Americas ("Nov 25" showed as "Nov 24").
 */
export function calendarDate(date: string | null | undefined): Date | null {
    if (!date) return null;
    const bare = date.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z?)?$/);
    if (bare) return new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3]));
    const d = new Date(date);
    return isNaN(d.getTime()) ? null : d;
}

const dayKeyLabel = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

/**
 * Availability written in another shape than the app's own ("Rango 2026-11-25 al 2026-11-26 (10:00 AM - 7:00 PM EST)", or a window with a
 * plain hyphen) is put into the shape the screens read: "Wed, Nov 25 – Thu, Nov 26 · 10:00 AM – 7:00 PM".
 */
export function normalizeAvailabilityLines(notes: string): string {
    return notes
        .split('\n')
        .map((line) => {
            const range = line.match(/^\s*(?:Rango|Range)\s+(\d{4}-\d{2}-\d{2})\s+(?:al|to)\s+(\d{4}-\d{2}-\d{2})\s*\(?\s*(\d{1,2}:\d{2} [AP]M)\s*[-–—]\s*(\d{1,2}:\d{2} [AP]M)[^)]*\)?\s*$/i);
            if (range) {
                const days = range[1] === range[2] ? dayKeyLabel(range[1]) : `${dayKeyLabel(range[1])} – ${dayKeyLabel(range[2])}`;
                return `${days} · ${range[3]} – ${range[4]}`;
            }
            // A window written with a hyphen, "to", no minutes ("9 AM – 12 PM") or lower case ("9am-12pm") is put in the app's own shape.
            return line.replace(
                /(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])\s*(?:[-–—]|to)\s*(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])(\s*[A-Z]{2,4})?\s*$/,
                (_m, h1, m1, a1, h2, m2, a2) => `${h1}:${m1 ?? '00'} ${String(a1).toUpperCase()} – ${h2}:${m2 ?? '00'} ${String(a2).toUpperCase()}`,
            );
        })
        .join('\n');
}

const to12h = (hhmm: string): string | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
    if (!m) return null;
    const h = Number(m[1]);
    if (h > 23) return null;
    return `${((h + 11) % 12) + 1}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
};

/**
 * The availability line the screens read ("Wed, Nov 25 – Thu, Nov 26 · 10:00 AM – 7:00 PM") from the structured `availability`
 * (MA-680). Null when it is missing or not understood: the line in `notes` then stays the source.
 */
export function availabilityLine(a: RequestAvailability | null | undefined): string | null {
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a.from ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(a.to ?? '')) return null;
    const start = to12h(a.windowStart ?? '');
    const end = to12h(a.windowEnd ?? '');
    if (!start || !end) return null;
    const days = a.from === a.to ? dayKeyLabel(a.from) : `${dayKeyLabel(a.from)} – ${dayKeyLabel(a.to)}`;
    return `${days} · ${start} – ${end}`;
}

/** Notes with the structured availability first and any availability line the owner's client wrote dropped (it said the same, worse). */
export function notesWithAvailability(notes: string | undefined, a: RequestAvailability | null | undefined): string | undefined {
    const line = availabilityLine(a);
    if (!line) return notes;
    const rest = (notes ?? '')
        .split('\n')
        .filter((l) => !(/(\d{1,2}:\d{2} [AP]M) – (\d{1,2}:\d{2} [AP]M)\s*$/.test(l.trim()) && !/^[A-Za-z][^:·]*: /.test(l.trim())))
        .join('\n')
        .trim();
    return rest ? `${line}\n${rest}` : line;
}

/**
 * Shapes a marketplace request like the rest of the feed so the existing cards can show it.
 * `address` carries only what the provider may see: the zip and the distance, never a street.
 */
export function toFeedRequest(m: MarketplaceRequest): AssistanceRequest {
    const loc = m.approximateLocation;
    const lat = loc?.lat ?? loc?.latitude;
    const lng = loc?.lng ?? loc?.longitude;
    const services = (m.services ?? []).map((s) => s.name).filter(Boolean);
    return {
        id: m.id,
        refCode: m.refCode ?? undefined,
        type: 'scheduled',
        assistanceType: m.assistanceType ?? 'scheduled',
        title: m.title || services.slice(0, 2).join(', '),
        car: vehicleLabel(m),
        address: m.zip ?? '',
        zip: m.zip ?? undefined,
        notes: notesWithAvailability(notesWithDay(m.notes, m.date), m.availability),
        budget: '',
        // Never a price from the customer: only the provider's own quote, once sent.
        price: m.myOffer?.price ?? undefined,
        distance: distanceLabel(m.distanceMiles) || undefined,
        date: m.date ?? undefined,
        createdAt: m.createdAt ?? undefined,
        status: 'pending',
        locationLat: typeof lat === 'number' ? lat : undefined,
        locationLng: typeof lng === 'number' ? lng : undefined,
        offersCloseAt: replyDeadline(m.offersCloseAt, m.date),
        myQuote: m.myOffer ? { price: m.myOffer.price ?? null, status: m.myOffer.status ?? null, validUntil: m.myOffer.validUntil ?? null, createdAt: m.myOffer.createdAt ?? null } : null,
    };
}

/** `"150"`, `"150.5"`, `"$1,150.50"` → `"150.00"` style string; null when it is not a positive amount. */
export function parsePrice(raw: string): string | null {
    const cleaned = raw.replace(/[$,\s]/g, '');
    if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n.toFixed(2);
}

export interface OfferForm {
    quoteType: 'final' | 'diagnostic_then_quote';
    price: string;
    diagnosticFee: string;
    description: string;
    warrantyDays: string;
    warrantyCoverage: string;
    /** Proposed slot, ISO. Both or none. */
    proposedStart?: string;
    proposedEnd?: string;
}

export type OfferFormError = 'price' | 'diagnosticFee' | 'description' | 'slot' | null;

export function validateOffer(f: OfferForm, now: Date = new Date()): OfferFormError {
    if (f.quoteType === 'final' && !parsePrice(f.price)) return 'price';
    if (f.quoteType === 'diagnostic_then_quote' && !parsePrice(f.diagnosticFee)) return 'diagnosticFee';
    if (f.description.trim().length < MIN_DESCRIPTION) return 'description';
    if (f.proposedStart || f.proposedEnd) {
        if (!f.proposedStart || !f.proposedEnd) return 'slot';
        const start = Date.parse(f.proposedStart);
        const end = Date.parse(f.proposedEnd);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start <= now.getTime() || end <= start) return 'slot';
    }
    return null;
}

/** The request body. `price` is forbidden on a diagnostic quote and `diagnosticFee` on a final one. */
export function buildOffer(f: OfferForm): OfferInput {
    const days = parseInt(f.warrantyDays.replace(/\D/g, ''), 10);
    return {
        quoteType: f.quoteType,
        ...(f.quoteType === 'final' ? { price: parsePrice(f.price) ?? undefined } : { diagnosticFee: parsePrice(f.diagnosticFee) ?? undefined }),
        description: f.description.trim(),
        ...(f.proposedStart && f.proposedEnd ? { proposedStart: f.proposedStart, proposedEnd: f.proposedEnd } : {}),
        ...(Number.isFinite(days) && days > 0 ? { warrantyDays: days } : {}),
        ...(f.warrantyCoverage.trim() ? { warrantyCoverage: f.warrantyCoverage.trim() } : {}),
    };
}

/** Which message a failed quote deserves. */
export type OfferSubmitProblem = 'closed' | 'slot' | 'price' | 'description' | FeedProblem;

export function offerSubmitProblem(code: string | undefined): OfferSubmitProblem {
    if (code === 'offers_closed' || code === 'request_unavailable') return 'closed';
    if (code === 'quote_slot_invalid' || code === 'quote_validity_invalid') return 'slot';
    if (code === 'quote_price_required' || code === 'quote_price_invalid' || code === 'quote_diagnostic_fee_required' || code === 'quote_amount_too_high') return 'price';
    if (code === 'quote_description_required') return 'description';
    return feedProblem(code);
}

// ── What the owner asked, read back from the request's notes ─────────────────

export interface RequestNotes {
    /** `workshop` when the owner will take the vehicle to a repair shop. */
    mode: 'onsite' | 'workshop';
    /** "Fri, Nov 20" or "Fri, Nov 20 – Sun, Nov 22"; empty when the notes carry none. */
    days: string;
    /** "8:00 AM – 12:00 PM"; empty when the notes carry none. */
    window: string;
    /** "8:00 AM": the time of day the request's `date` carries, for when the notes name no window. Empty for a bare day. */
    startTime: string;
    /** The owner's words for one service, by the service's name. */
    serviceNotes: Record<string, string>;
    other: string;
    symptoms: string;
}

const WINDOW_LINE = /(\d{1,2}:\d{2} [AP]M) – (\d{1,2}:\d{2} [AP]M)\s*$/;

/** Reads the free text the app writes (`buildNotes`): the window line, service details, other request, symptoms. */
export function parseRequestNotes(notes: string | null | undefined, date?: string | null): RequestNotes {
    const out: RequestNotes = { mode: 'onsite', days: '', window: '', startTime: '', serviceNotes: {}, other: '', symptoms: '' };
    let last: { kind: 'service' | 'other' | 'symptoms'; key?: string } | null = null;
    for (const raw of (notesWithDay(notes, date) ?? '').split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        const win = line.match(WINDOW_LINE);
        if (/^At a repair shop/.test(line)) {
            out.mode = 'workshop';
            last = null;
        } else if (win && !out.window && !/^[A-Za-z][^:·]*: /.test(line)) {
            out.window = `${win[1]} – ${win[2]}`;
            out.days = line.replace(WINDOW_LINE, '').replace(/\s*·\s*$/, '').trim();
            last = null;
        } else if (/^Other request: /.test(line)) {
            out.other = line.replace(/^Other request: /, '');
            last = { kind: 'other' };
        } else if (/^Symptoms \/ special requests: /.test(line)) {
            out.symptoms = line.replace(/^Symptoms \/ special requests: /, '');
            last = { kind: 'symptoms' };
        } else {
            const m = line.match(/^(.+?): (.+)$/);
            if (m) {
                out.serviceNotes[m[1]] = m[2];
                last = { kind: 'service', key: m[1] };
            } else if (last?.kind === 'symptoms') out.symptoms += `\n${line}`;
            else if (last?.kind === 'other') out.other += `\n${line}`;
            else if (last?.kind === 'service' && last.key) out.serviceNotes[last.key] += `\n${line}`;
        }
    }
    // No window in the notes: the request's own date still says when it starts, if it is more than a bare day.
    if (!out.window && date && !/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0+)?Z?)?$/.test(date)) {
        const d = new Date(date);
        if (!isNaN(d.getTime())) out.startTime = `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
    }
    return out;
}

/**
 * What a card says about when a scheduled request is wanted: the days (the whole range) and the hours, or just the start when the
 * notes carry no window. `null` when the request says nothing about it.
 */
export function requestWhenParts(notes: string | null | undefined, date?: string | null, locale = 'en-US'): { days: string; window: string; startTime: string } | null {
    const n = parseRequestNotes(notes, date);
    const days = n.days || (calendarDate(date)?.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }) ?? '');
    if (!days && !n.window && !n.startTime) return null;
    return { days, window: n.window, startTime: n.startTime };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad2 = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * The days the owner is available, as `YYYY-MM-DD` keys: from the request's date through the last day
 * named in `days` ("Fri, Nov 20 – Sun, Nov 22"). A single day when there is no range or it cannot be read.
 */
export function requestDays(days: string, date: string | null | undefined): string[] {
    const start = calendarDate(date);
    if (!start) return [];
    const first = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const end = days.split('–')[1]?.match(/([A-Z][a-z]{2}) (\d{1,2})/);
    if (!end) return [keyOf(first)];
    const month = MONTHS.indexOf(end[1]);
    if (month < 0) return [keyOf(first)];
    let last = new Date(first.getFullYear(), month, parseInt(end[2], 10));
    if (last < first) last = new Date(first.getFullYear() + 1, month, parseInt(end[2], 10));
    const keys: string[] = [];
    for (let d = new Date(first); d <= last && keys.length < 8; d.setDate(d.getDate() + 1)) keys.push(keyOf(d));
    return keys;
}

/** "8:00 AM" → 480. NaN when it does not read as a time. */
export function minutesOf(label: string): number {
    const m = label.match(/^(\d{1,2}):(\d{2}) ([AP]M)$/);
    if (!m) return NaN;
    return (parseInt(m[1], 10) % 12) * 60 + parseInt(m[2], 10) + (m[3] === 'PM' ? 12 * 60 : 0);
}

/** Arrival times the technician can offer inside the owner's window: its start, then every full hour before its end. */
export function arrivalTimes(window: string, startTime = ''): number[] {
    const [a, b] = window.split(' – ');
    const from = minutesOf(a ?? '');
    const to = minutesOf(b ?? '');
    // No readable window (the request did not carry one in a shape we know): the technician still has to be able to name an arrival,
    // so the day is offered from 8:00 AM to 6:00 PM, on the hour. The customer sees the exact time in the quote anyway.
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
        // Only the start is known (the request's own date): nothing before it is offered, then every full hour until 6:00 PM.
        const start = minutesOf(startTime);
        if (Number.isFinite(start)) {
            const out = [start];
            for (let m = (Math.floor(start / 60) + 1) * 60; m <= Math.max(18 * 60, start + 120) && out.length < 8; m += 60) out.push(m);
            return out;
        }
        return Array.from({ length: 11 }, (_, i) => (8 + i) * 60);
    }
    const out: number[] = [from];
    for (let m = (Math.floor(from / 60) + 1) * 60; m < to && out.length < 8; m += 60) out.push(m);
    return out;
}

// ── The quote, the way the design builds it ──────────────────────────────────

export const DURATIONS = [
    { id: '1h', label: '1 h', minutes: 60 },
    { id: '1.5h', label: '1.5 h', minutes: 90 },
    { id: '2h', label: '2 h', minutes: 120 },
    { id: '3h', label: '3 h+', minutes: 180 },
] as const;

export const WARRANTIES = [
    { id: '30d', label: '30 days', days: 30 },
    { id: '90d', label: '90 days', days: 90 },
    { id: '6m', label: '6 months', days: 180 },
    { id: '12m', label: '12 months', days: 365 },
] as const;

export interface QuoteLine {
    name: string;
    on: boolean;
    /** What the technician typed; empty until filled. */
    price: string;
}

export interface QuoteDraft {
    lines: QuoteLine[];
    partsIncluded: boolean;
    /** How the parts are handled, as the technician picks it: inside the prices, charged on their own or supplied by the customer. */
    partsMode?: 'included' | 'separate' | 'customer';
    /** What the technician charges for the parts, apart from the services; empty when there is none. */
    partsPrice?: string;
    /** `YYYY-MM-DD` of the arrival day. */
    day: string;
    /** Arrival time, minutes from midnight. */
    time: number | null;
    durationId: (typeof DURATIONS)[number]['id'];
    warrantyId: (typeof WARRANTIES)[number]['id'];
    message: string;
}

/** `"1,250.5"` → 1250.5; 0 when it is not a number. */
export const amountOf = (raw: string): number => {
    const n = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : 0;
};

export interface QuoteTotals {
    subtotal: number;
    parts: number;
    total: number;
    priced: QuoteLine[];
    notIncluded: string[];
    /** A service is switched on but has no price. */
    missingPrice: boolean;
    valid: boolean;
}

export function quoteTotals(q: QuoteDraft): QuoteTotals {
    const priced = q.lines.filter((l) => l.on && amountOf(l.price) > 0);
    const subtotal = priced.reduce((s, l) => s + amountOf(l.price), 0);
    const parts = amountOf(q.partsPrice ?? '');
    const missingPrice = q.lines.some((l) => l.on && amountOf(l.price) <= 0);
    return {
        subtotal,
        parts,
        total: subtotal + parts,
        priced,
        notIncluded: q.lines.filter((l) => !l.on).map((l) => l.name),
        missingPrice,
        valid: priced.length > 0 && !missingPrice,
    };
}

/** Start and end of the arrival slot (ISO), from the day, the time and how long the job takes. */
export function arrivalSlot(q: QuoteDraft): { start: string; end: string } | null {
    if (!q.day || q.time === null) return null;
    const [y, m, d] = q.day.split('-').map(Number);
    const start = new Date(y, m - 1, d, Math.floor(q.time / 60), q.time % 60, 0, 0);
    const minutes = DURATIONS.find((x) => x.id === q.durationId)?.minutes ?? 120;
    return { start: start.toISOString(), end: new Date(start.getTime() + minutes * 60000).toISOString() };
}

/** What the owner reads, and the machine block their app lists as service lines. */
export function buildQuoteDescription(q: QuoteDraft): string {
    const t = quoteTotals(q);
    const lines = [`Quote for: ${t.priced.map((l) => l.name).join(', ')}.`];
    if (t.notIncluded.length) lines.push(`Not included: ${t.notIncluded.join(', ')}.`);
    lines.push(t.parts > 0 ? `Parts: $${t.parts.toFixed(2)}.` : q.partsIncluded ? 'Parts included in the prices.' : 'Parts supplied by the customer.');
    if (q.message.trim()) lines.push(q.message.trim());
    const block = {
        items: [
            ...q.lines.map((l) => ({
                serviceName: l.name,
                status: l.on ? 'quoted' : 'not_quoted',
                ...(l.on ? { laborPrice: amountOf(l.price), itemTotal: amountOf(l.price) } : {}),
            })),
            ...(t.parts > 0 ? [{ serviceName: 'Parts', status: 'quoted', laborPrice: t.parts, itemTotal: t.parts }] : []),
        ],
    };
    return `${lines.join('\n')}\n[MA_ITEMIZED_QUOTE:v1]${JSON.stringify(block)}[/MA_ITEMIZED_QUOTE]`;
}

/** The body of `POST /assistance/:id/offers` for the design's quote: one final price for everything priced. */
export function buildQuoteOffer(q: QuoteDraft): OfferInput {
    const slot = arrivalSlot(q);
    const days = WARRANTIES.find((w) => w.id === q.warrantyId)?.days;
    return {
        quoteType: 'final',
        price: quoteTotals(q).total.toFixed(2),
        description: buildQuoteDescription(q),
        ...(slot ? { proposedStart: slot.start, proposedEnd: slot.end } : {}),
        ...(days ? { warrantyDays: days } : {}),
    };
}

/** Why a quote cannot be sent yet. */
export function quoteProblem(q: QuoteDraft, now: Date = new Date()): 'services' | 'prices' | 'parts' | 'arrival' | null {
    const t = quoteTotals(q);
    if (!t.valid) return t.priced.length === 0 && !t.missingPrice ? 'services' : 'prices';
    // Parts charged on their own need their amount: without it the quote would read as if the customer supplies them.
    if (q.partsMode === 'separate' && t.parts <= 0) return 'parts';
    const slot = arrivalSlot(q);
    if (!slot || Date.parse(slot.start) <= now.getTime()) return 'arrival';
    return null;
}

/**
 * Notes written by another system in one run ("[SCHEDULED ASSISTANCE] | Modality: Mobile / On-site | Disponibilidad: Rango 2026-12-07 al
 * 2026-12-11 (9:00 AM - 5:00 PM EST) | Zona horaria: America/New_York | Required services: Oil change") are put one fact per line, with no
 * tags or separators, and the availability in the app's own shape. A line already in that shape (or any note without " | ") is left alone.
 */
export function formatRequestNotes(notes: string | null | undefined): string {
    if (!notes) return '';
    const out: string[] = [];
    const add = (line: string) => {
        const l = line.trim();
        if (l && !out.includes(l)) out.push(l);
    };
    for (const raw of notes.split('\n')) {
        if (!raw.includes(' | ') && !/^\s*\[[^\]]*\]\s*$/.test(raw)) {
            add(raw);
            continue;
        }
        for (const part of raw.split(/\s*\|\s*/)) {
            const seg = part.trim();
            if (!seg || /^\[[^\]]*\]$/.test(seg)) continue;
            const avail = seg.match(/^(?:Disponibilidad|Availability):\s*(.+)$/i);
            if (avail) add(normalizeAvailabilityLines(avail[1]));
            else add(seg.replace(/^Zona horaria:/i, 'Time zone:'));
        }
    }
    return out.join('\n');
}
