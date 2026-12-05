import type { VaultDocument, VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { documentExpiry } from '@/lib/vault/history';
import type { MaintenanceKind, MaintenanceStep } from '@/lib/vault/maintenance';

/**
 * What the owner could do next, read from the vehicle's history: a short list, most useful first. It only suggests having something checked
 * or keeping the vault complete: it never says a vehicle is fine or what is wrong, and it makes nothing up when a figure is missing.
 */
export type NextStep =
    | { kind: 'obd'; count: number }
    | { kind: 'due'; months: number }
    | { kind: 'recalls'; count: number }
    /** Always offered: show it to a mechanic by video call. */
    | { kind: 'video' }
    /** Always offered: plan the next service; says when the last one was, if known. */
    | { kind: 'schedule'; lastServiceAt: string | null }
    | { kind: 'docExpiring'; title: string; days: number; expired: boolean }
    /** The vehicle has no tire size (width, aspect ratio, rim): useful to quote the right tires. */
    | { kind: 'tireSize' }
    /** A usual job (tires, oil, brakes) with no record: loading it lets the timeline say when the next one is due. */
    | { kind: 'noRecord'; what: MaintenanceKind }
    | { kind: 'noInsurance' }
    | { kind: 'empty' };

const DAY = 86_400_000;
/** A scan older than this no longer says how the vehicle is now. */
const OBD_FRESH_DAYS = 90;
/** Months without a service after which a check-up is suggested. */
const DUE_MONTHS = 6;
/** The jobs worth asking the owner to load, the first one missing is the tip. */
const RECORD_PRIORITY: readonly MaintenanceKind[] = ['rotation', 'oil', 'brakes'];
/** The strip shows a few at most. */
const MAX_STEPS = 5;

const codesOf = (i: VaultItem): number => {
    const codes = (i.details as { codes?: unknown } | null | undefined)?.codes;
    return Array.isArray(codes) ? codes.length : 0;
};

export function nextSteps(opts: { items: readonly VaultItem[]; docs?: readonly VaultDocument[]; lastServiceAt: string | null; recallCount: number; maintenance?: readonly MaintenanceStep[]; tiresMissing?: boolean; now?: number }): NextStep[] {
    const now = opts.now ?? Date.now();
    const docs = opts.docs ?? [];

    // The two ways to ask for help always come first: a video call, and a scheduled service. When the history says why, they say it.
    const lastObd = [...opts.items].filter((i) => i.type === 'obd').sort((a, b) => b.at.localeCompare(a.at))[0];
    const video: NextStep = lastObd && codesOf(lastObd) > 0 && now - Date.parse(lastObd.at) <= OBD_FRESH_DAYS * DAY ? { kind: 'obd', count: codesOf(lastObd) } : { kind: 'video' };

    const last = opts.lastServiceAt ? Date.parse(opts.lastServiceAt) : NaN;
    const months = Number.isFinite(last) ? Math.floor((now - last) / (30 * DAY)) : NaN;
    const schedule: NextStep = Number.isFinite(months) && months >= DUE_MONTHS ? { kind: 'due', months } : { kind: 'schedule', lastServiceAt: Number.isFinite(last) ? (opts.lastServiceAt as string) : null };

    const out: NextStep[] = [video, schedule];

    // The vehicle has no tire size: asked for first among the optional ones, it is what a technician needs to quote tires.
    if (opts.tiresMissing) out.push({ kind: 'tireSize' });

    const hasHistory = opts.items.some((i) => i.type === 'service' || i.type === 'manual') || Number.isFinite(last);
    // With a history but no record of a usual job (the tires, first): ask for it, it is what lets the timeline say when the next one is due.
    // With no history at all the "add your services" tip below already asks for everything.
    const missing = hasHistory ? RECORD_PRIORITY.find((k) => (opts.maintenance ?? []).some((m) => m.kind === k && m.estimated)) : undefined;
    if (missing) out.push({ kind: 'noRecord', what: missing });

    // The document closest to (or past) its expiry date.
    const expiring = docs
        .map((d) => ({ d, e: documentExpiry(d, now) }))
        .filter((x) => x.e.state === 'soon' || x.e.state === 'expired')
        .sort((a, b) => (a.e as { days: number }).days - (b.e as { days: number }).days)[0];
    if (expiring) out.push({ kind: 'docExpiring', title: expiring.d.title, days: (expiring.e as { days: number }).days, expired: expiring.e.state === 'expired' });

    if (opts.recallCount > 0) out.push({ kind: 'recalls', count: opts.recallCount });

    if (!hasHistory) out.push({ kind: 'empty' });
    else if (!docs.some((d) => d.kind === 'insurance')) out.push({ kind: 'noInsurance' });

    return out.slice(0, MAX_STEPS);
}
