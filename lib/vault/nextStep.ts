import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';

/**
 * What the owner should do next, read from the vehicle's history. Only suggests having something checked: it never says a vehicle is fine
 * or what is wrong, and it makes nothing up when a figure is missing.
 */
export type NextStep =
    | { kind: 'obd'; count: number }
    | { kind: 'due'; months: number }
    | { kind: 'recalls'; count: number }
    | { kind: 'empty' }
    | { kind: 'ok' };

const DAY = 86_400_000;
/** A scan older than this no longer says how the vehicle is now. */
const OBD_FRESH_DAYS = 90;
/** Months without a service after which a check-up is suggested. */
const DUE_MONTHS = 6;

const codesOf = (i: VaultItem): number => {
    const codes = (i.details as { codes?: unknown } | null | undefined)?.codes;
    return Array.isArray(codes) ? codes.length : 0;
};

export function nextStep(opts: { items: readonly VaultItem[]; lastServiceAt: string | null; recallCount: number; now?: number }): NextStep {
    const now = opts.now ?? Date.now();

    const lastObd = [...opts.items].filter((i) => i.type === 'obd').sort((a, b) => b.at.localeCompare(a.at))[0];
    if (lastObd && codesOf(lastObd) > 0 && now - Date.parse(lastObd.at) <= OBD_FRESH_DAYS * DAY) return { kind: 'obd', count: codesOf(lastObd) };

    const last = opts.lastServiceAt ? Date.parse(opts.lastServiceAt) : NaN;
    if (Number.isFinite(last)) {
        const months = Math.floor((now - last) / (30 * DAY));
        if (months >= DUE_MONTHS) return { kind: 'due', months };
    }

    if (opts.recallCount > 0) return { kind: 'recalls', count: opts.recallCount };

    const hasHistory = opts.items.some((i) => i.type === 'service' || i.type === 'manual') || Number.isFinite(last);
    return hasHistory ? { kind: 'ok' } : { kind: 'empty' };
}
