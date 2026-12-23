import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';

/**
 * The maintenance timeline of a vehicle: what usually comes next and when, read from what the owner has done (the history) and the mileage now.
 * The intervals are the usual ones for most passenger vehicles, not the manufacturer's schedule for a VIN (nothing in the backend has it): the
 * screen says so. A figure that cannot be known is left out, never invented.
 */
export type MaintenanceKind =
    | 'oil' | 'rotation' | 'brakes' | 'cabinFilter' | 'airFilter' | 'brakeFluid' | 'battery' | 'coolant' | 'transmission' | 'sparkPlugs';

interface Rule {
    kind: MaintenanceKind;
    /** Usual interval in miles, if the job is by distance. */
    miles?: number;
    /** Usual interval in months, if the job is also (or only) by time. */
    months?: number;
    /** A history entry whose title says this job was done (English and Spanish). */
    done: RegExp;
    /** Titles that look similar but are another job. */
    not?: RegExp;
}

export const MAINTENANCE_RULES: readonly Rule[] = [
    { kind: 'oil', miles: 7500, months: 6, done: /\boil\b|aceite|lubric/i },
    { kind: 'rotation', miles: 6000, months: 6, done: /rotat|rotaci/i },
    { kind: 'brakes', miles: 12000, months: 12, done: /brake|freno|\bpads?\b|pastilla/i, not: /fluid|l[ií]quido/i },
    { kind: 'cabinFilter', miles: 15000, months: 12, done: /cabin|habit[aá]culo|polen/i },
    { kind: 'airFilter', miles: 20000, months: 24, done: /air filter|filtro de aire/i, not: /cabin|habit[aá]culo/i },
    { kind: 'brakeFluid', months: 24, done: /brake fluid|l[ií]quido de freno/i },
    { kind: 'battery', months: 48, done: /batter|bater[ií]a/i },
    { kind: 'coolant', miles: 60000, months: 60, done: /coolant|antifreeze|refriger|anticongel/i },
    { kind: 'transmission', miles: 60000, done: /transmission|transmisi[oó]n|gearbox|caja de cambio/i },
    { kind: 'sparkPlugs', miles: 60000, done: /spark|buj[ií]a/i },
];

export type MaintenanceState = 'overdue' | 'soon' | 'later';

export interface MaintenanceStep {
    kind: MaintenanceKind;
    state: MaintenanceState;
    /** The mileage it is due at, if the job is by distance. */
    dueMiles: number | null;
    /** Miles to go to `dueMiles` (negative: past due); null when the mileage now is not known. */
    milesLeft: number | null;
    /** The day it is due by (ISO), if the job is by time and was done before. */
    dueAt: string | null;
    daysLeft: number | null;
    lastAt: string | null;
    lastMiles: number | null;
    /** The usual interval, for "typically every …". */
    everyMiles: number | null;
    /** No record of it being done: the milestone is estimated from the mileage alone. */
    estimated: boolean;
}

const DAY = 86_400_000;
/** "Coming up": within this many miles / days of being due. */
const SOON_MILES = 1000;
const SOON_DAYS = 30;
/** To put a job by time and one by distance in one order: a vehicle does about this many miles a day. */
const MILES_PER_DAY = 40;

const addMonths = (iso: string, months: number): string => {
    const d = new Date(iso);
    d.setMonth(d.getMonth() + months);
    return d.toISOString();
};

/** Services and entries the owner added: the ones that say a job was done. Scans, readings and documents do not. */
const isDone = (i: VaultItem) => i.type === 'service' || i.type === 'manual';

export function upcomingMaintenance(opts: { items: readonly VaultItem[]; mileage: number | null; now?: number }): MaintenanceStep[] {
    const now = opts.now ?? Date.now();
    const done = [...opts.items].filter(isDone).sort((a, b) => b.at.localeCompare(a.at));
    const out: MaintenanceStep[] = [];

    for (const rule of MAINTENANCE_RULES) {
        const last = done.find((i) => !!i.title && rule.done.test(i.title) && !(rule.not && rule.not.test(i.title)));
        const lastAt = last?.at ?? null;
        const lastMiles = typeof last?.mileage === 'number' ? last.mileage : null;

        let dueMiles: number | null = null;
        let estimated = false;
        if (rule.miles) {
            if (lastMiles !== null) dueMiles = lastMiles + rule.miles;
            else if (opts.mileage !== null) {
                // Never recorded (or with no mileage): the next milestone of the usual interval above the mileage now.
                dueMiles = Math.max(rule.miles, Math.ceil(opts.mileage / rule.miles) * rule.miles);
                // Sitting exactly on a milestone with nothing recorded is no proof it is overdue: point to the next one.
                if (dueMiles === opts.mileage) dueMiles += rule.miles;
                estimated = true;
            }
        }
        const dueAt = rule.months && lastAt ? addMonths(lastAt, rule.months) : null;
        if (dueMiles === null && dueAt === null) continue;

        const milesLeft = dueMiles !== null && opts.mileage !== null ? dueMiles - opts.mileage : null;
        const daysLeft = dueAt ? Math.floor((Date.parse(dueAt) - now) / DAY) : null;

        const overdue = (milesLeft !== null && milesLeft < 0) || (daysLeft !== null && daysLeft < 0);
        const soon = (milesLeft !== null && milesLeft <= SOON_MILES) || (daysLeft !== null && daysLeft <= SOON_DAYS);
        out.push({
            kind: rule.kind,
            state: overdue ? 'overdue' : soon ? 'soon' : 'later',
            dueMiles,
            milesLeft,
            dueAt,
            daysLeft,
            lastAt,
            lastMiles,
            everyMiles: rule.miles ?? null,
            estimated,
        });
    }

    const rank = { overdue: 0, soon: 1, later: 2 } as const;
    // The one closest to being due first (distance and time on the same scale).
    const urgency = (s: MaintenanceStep) => Math.min(s.milesLeft ?? Infinity, s.daysLeft !== null ? s.daysLeft * MILES_PER_DAY : Infinity);
    return out.sort((a, b) => rank[a.state] - rank[b.state] || urgency(a) - urgency(b));
}
