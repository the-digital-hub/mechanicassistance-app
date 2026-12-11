import type { VaultDocument, VaultItem, VaultItemType } from '@/lib/dao/VehicleVaultDAO';

/** The filter chips of the timeline: everything, or one type. */
export type VaultFilter = 'all' | VaultItemType;

export const VAULT_FILTERS: readonly VaultFilter[] = ['all', 'service', 'mileage', 'obd', 'manual', 'document'];

export interface VaultSummaryView {
    services: number | null;
    mileage: number | null;
    lastServiceAt: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const pick = (o: Record<string, unknown>, keys: string[]): unknown => {
    for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
    return undefined;
};

/**
 * The backend's `summary` carries completed services, the date of the last one, the current mileage and since when there is a record.
 * Its exact key names are not pinned down in the contract, so the usual spellings are all accepted; anything missing is `null`
 * (the screen leaves that figure out rather than showing a made-up zero).
 */
export function normalizeSummary(raw: Record<string, unknown> | null | undefined, items: readonly VaultItem[] = []): VaultSummaryView {
    const s = raw ?? {};
    const services = num(pick(s, ['servicesCompleted', 'completedServices', 'services', 'serviceCount']));
    const mileage = num(pick(s, ['currentMileage', 'mileage', 'latestMileage']));
    const last = str(pick(s, ['lastServiceAt', 'lastServiceDate', 'lastService']));
    return {
        services: services ?? (items.length ? items.filter((i) => i.type === 'service').length : null),
        mileage: mileage ?? latestMileage(items),
        lastServiceAt: last ?? latestService(items),
    };
}

function latestMileage(items: readonly VaultItem[]): number | null {
    const withMileage = items.filter((i) => typeof i.mileage === 'number').sort((a, b) => b.at.localeCompare(a.at));
    return withMileage.length ? (withMileage[0].mileage as number) : null;
}

function latestService(items: readonly VaultItem[]): string | null {
    const s = items.filter((i) => i.type === 'service').sort((a, b) => b.at.localeCompare(a.at));
    return s.length ? s[0].at : null;
}

export function filterItems(items: readonly VaultItem[], filter: VaultFilter): VaultItem[] {
    return filter === 'all' ? [...items] : items.filter((i) => i.type === filter);
}

/** Counts per type, for the chips; only types with something are worth a chip. */
export function countByType(items: readonly VaultItem[]): Record<VaultItemType, number> {
    const out: Record<VaultItemType, number> = { service: 0, mileage: 0, obd: 0, manual: 0, document: 0 };
    for (const i of items) if (i.type in out) out[i.type] += 1;
    return out;
}

/** Newest first, the way the backend returns it; this keeps a merged list in that order. */
export const newestFirst = (a: VaultItem, b: VaultItem) => b.at.localeCompare(a.at);

/** Merges a further page into the list without repeating an item. */
export function mergePages(current: readonly VaultItem[], more: readonly VaultItem[]): VaultItem[] {
    const seen = new Set(current.map((i) => i.id));
    return [...current, ...more.filter((i) => !seen.has(i.id))].sort(newestFirst);
}

export type DocExpiry = { state: 'none' } | { state: 'valid'; days: number } | { state: 'soon'; days: number } | { state: 'expired'; days: number };

const DAY = 86_400_000;

/** A document's standing against its expiry date: "soon" is within 30 days. */
export function documentExpiry(doc: Pick<VaultDocument, 'expiresAt'>, now: number = Date.now()): DocExpiry {
    const end = doc.expiresAt ? Date.parse(doc.expiresAt) : NaN;
    if (!Number.isFinite(end)) return { state: 'none' };
    const days = Math.ceil((end - now) / DAY);
    if (days < 0) return { state: 'expired', days: -days };
    return days <= 30 ? { state: 'soon', days } : { state: 'valid', days };
}

/** `YYYY-MM-DD` of a local date, the format `occurredOn` takes. */
export function toDay(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Parses what the owner typed in a money field into cents; null when empty or not a number. */
export function parseCostCents(input: string): number | null {
    const clean = input.replace(/[^0-9.,]/g, '').replace(',', '.');
    if (!clean) return null;
    const n = Number(clean);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

/** Parses a mileage typed with separators ("42,300"); null when empty or not a whole number. */
export function parseMileage(input: string): number | null {
    const digits = input.replace(/[^0-9]/g, '');
    if (!digits) return null;
    const n = Number(digits);
    return Number.isSafeInteger(n) ? n : null;
}

/**
 * Mileage readings that repeat the last known figure say nothing new (every request that declares the same odometer writes one):
 * only the first reading of each value stays, and everything else is untouched.
 */
export function dropRepeatedMileage(items: readonly VaultItem[]): VaultItem[] {
    const oldestFirst = [...items].sort((a, b) => a.at.localeCompare(b.at));
    let last: number | null = null;
    const drop = new Set<string>();
    for (const i of oldestFirst) {
        if (i.type !== 'mileage' || i.mileage == null) continue;
        if (i.mileage === last) drop.add(i.id);
        else last = i.mileage;
    }
    return items.filter((i) => !drop.has(i.id));
}

/**
 * A calendar day (`YYYY-MM-DD`, or an ISO date-time) as text in the user's language, without the one-day shift a UTC midnight suffers in
 * timezones behind UTC. Null when it is not a date.
 */
export function formatDay(value: string | null | undefined, locale: string): string | null {
    const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** One page of a list, `size` at a time (the page is clamped into range). `from`/`to` are 1-based, for "1–10 of 19". */
export function paginate<T>(items: readonly T[], page: number, size: number): { items: T[]; page: number; pages: number; from: number; to: number; total: number } {
    const total = items.length;
    const pages = Math.max(1, Math.ceil(total / size));
    const p = Math.min(Math.max(0, page), pages - 1);
    const start = p * size;
    const slice = items.slice(start, start + size);
    return { items: slice, page: p, pages, from: total === 0 ? 0 : start + 1, to: start + slice.length, total };
}
