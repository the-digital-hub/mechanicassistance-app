import type { VaultDocument, VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { documentExpiry } from '@/lib/vault/history';

/**
 * What the owner could do next, read from the vehicle's history: a short list, most useful first. It only suggests having something checked
 * or keeping the vault complete: it never says a vehicle is fine or what is wrong, and it makes nothing up when a figure is missing.
 */
export type NextStep =
    | { kind: 'obd'; count: number }
    | { kind: 'due'; months: number }
    | { kind: 'recalls'; count: number }
    | { kind: 'docExpiring'; title: string; days: number; expired: boolean }
    | { kind: 'noInsurance' }
    | { kind: 'empty' }
    | { kind: 'ok' };

const DAY = 86_400_000;
/** A scan older than this no longer says how the vehicle is now. */
const OBD_FRESH_DAYS = 90;
/** Months without a service after which a check-up is suggested. */
const DUE_MONTHS = 6;
/** The strip shows a few at most. */
const MAX_STEPS = 4;

const codesOf = (i: VaultItem): number => {
    const codes = (i.details as { codes?: unknown } | null | undefined)?.codes;
    return Array.isArray(codes) ? codes.length : 0;
};

export function nextSteps(opts: { items: readonly VaultItem[]; docs?: readonly VaultDocument[]; lastServiceAt: string | null; recallCount: number; now?: number }): NextStep[] {
    const now = opts.now ?? Date.now();
    const docs = opts.docs ?? [];
    const out: NextStep[] = [];

    const lastObd = [...opts.items].filter((i) => i.type === 'obd').sort((a, b) => b.at.localeCompare(a.at))[0];
    if (lastObd && codesOf(lastObd) > 0 && now - Date.parse(lastObd.at) <= OBD_FRESH_DAYS * DAY) out.push({ kind: 'obd', count: codesOf(lastObd) });

    const last = opts.lastServiceAt ? Date.parse(opts.lastServiceAt) : NaN;
    if (Number.isFinite(last)) {
        const months = Math.floor((now - last) / (30 * DAY));
        if (months >= DUE_MONTHS) out.push({ kind: 'due', months });
    }

    // The document closest to (or past) its expiry date.
    const expiring = docs
        .map((d) => ({ d, e: documentExpiry(d, now) }))
        .filter((x) => x.e.state === 'soon' || x.e.state === 'expired')
        .sort((a, b) => (a.e as { days: number }).days - (b.e as { days: number }).days)[0];
    if (expiring) out.push({ kind: 'docExpiring', title: expiring.d.title, days: (expiring.e as { days: number }).days, expired: expiring.e.state === 'expired' });

    if (opts.recallCount > 0) out.push({ kind: 'recalls', count: opts.recallCount });

    const hasHistory = opts.items.some((i) => i.type === 'service' || i.type === 'manual') || Number.isFinite(last);
    if (!hasHistory) out.push({ kind: 'empty' });
    else if (!docs.some((d) => d.kind === 'insurance')) out.push({ kind: 'noInsurance' });

    return out.length ? out.slice(0, MAX_STEPS) : [{ kind: 'ok' }];
}
