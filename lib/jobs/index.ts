import { formatMoney } from '../payments/paymentSource';

/**
 * Job board: openings that dealerships, repair shops and others post for technicians to work by the hour or by the day.
 * Contract for the backend: docs/backend-job-board.md.
 *
 * Off: the board is only offered in development builds, with sample openings kept in memory. On: the profile row, the
 * Settings switch, the dashboard card and the push all go live (the app asks the backend). On since 2026-12-10: both sides of the
 * backend are deployed (MA-692, MA-693).
 */
export const JOBS_LIVE = true;

/**
 * Whether a technician can take back an application the business has not answered yet ("Withdraw application").
 * The backend has `DELETE /api/job-openings/:id/applications/me` in production since 15-dic (MA-709).
 */
export const WITHDRAW_LIVE = true;

/** Whether this build shows the job board at all. */
export const JOBS_ENABLED = JOBS_LIVE || __DEV__;

export type JobEmployerType = 'dealership' | 'repair_shop' | 'body_shop' | 'other';
export type JobPayUnit = 'hour' | 'day';
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
const WEEK: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export interface JobOpening {
    id: string;
    /**
     * The business's name. Kept back until the business answers the technician's application (contacted /
     * interested): the backend sends null before that (and only then the exact address), so the app never has it to show.
     */
    employerName?: string | null;
    employerType: JobEmployerType;
    title: string;
    description: string;
    city: string;
    state: string;
    /** Where the business is. The app shows only the area around it (a circle), never the pin. */
    latitude?: number | null;
    longitude?: number | null;
    /** From the technician's last known position. Null when unknown. */
    distanceMiles?: number | null;
    payAmount: number;
    payUnit: JobPayUnit;
    /** Free text from the form, the shop's own words ("Sat–Sun, 8am–4pm"): shown when the structured fields below are missing. */
    schedule: string;
    /** When it is needed. `YYYY-MM-DD`: the day for a by-the-day opening, the first day for a by-the-hour one. */
    startsOn?: string | null;
    /** Last day, when it runs over several. */
    endsOn?: string | null;
    /** The days of the week worked, for an opening that repeats. */
    days?: Weekday[] | null;
    /** `HH:mm`, 24 hours. */
    startTime?: string | null;
    endTime?: string | null;
    specialty?: string | null;
    /** Certifications the business asks for ("ASE A5 — Brakes", "ASE Master Automotive Technician", "EPA Section 609"). */
    certifications?: string[] | null;
    /** How many technicians the business needs. */
    positions?: number | null;
    /** Years of experience asked for. */
    experienceYears?: number | null;
    /** Free text: "Own hand tools, valid driver license, bilingual preferred". */
    additionalRequirements?: string | null;
    /** Last day to apply (`YYYY-MM-DD`). After it the backend stops listing the opening. */
    applyBy?: string | null;
    publishedAt: string;
    expiresAt: string;
    /** Whether this technician already applied. */
    applied?: boolean;
    /**
     * Where the technician's application stands, once applied: `pending` until the business answers, `contacted` / `interested`
     * when it has (the same moment the name is revealed and the `job_application_update` push goes out). Optional: until the
     * backend sends it (MA-706) the app only knows `applied`.
     */
    applicationStatus?: 'pending' | 'contacted' | 'interested' | 'accepted' | 'rejected' | 'withdrawn';
    /** Only once the business accepted the technician (MA-712): the exact address of the branch; `null` in every other state. */
    address?: string | null;
    /** Only once accepted: how to reach the business (from its business data, never a personal account). */
    workshopContact?: { contactName?: string | null; phone?: string | null; email?: string | null } | null;
    acceptedAt?: string | null;
}

/** The business has answered this technician's application: it will get in touch. */
export function applicationAnswered(o: Pick<JobOpening, 'applied' | 'applicationStatus'>): boolean {
    return !!o.applied && (o.applicationStatus === 'contacted' || o.applicationStatus === 'interested');
}

/** The business picked this technician (final: it cannot be withdrawn). Its name, exact address and contact are shown. */
export function applicationAccepted(o: Pick<JobOpening, 'applied' | 'applicationStatus'>): boolean {
    return !!o.applied && o.applicationStatus === 'accepted';
}

/** The business looked at the application and is not moving forward with it (the name stays hidden). */
export function applicationDeclined(o: Pick<JobOpening, 'applied' | 'applicationStatus'>): boolean {
    return !!o.applied && o.applicationStatus === 'rejected';
}

type T = (key: string, options?: Record<string, unknown>) => string;

/** The business's name, or, while it is kept back, "A dealership in Coral Springs". */
export function employerLabel(o: Pick<JobOpening, 'employerName' | 'employerType' | 'city'>, t: T): string {
    return o.employerName?.trim() || t(`jobs.anonymous.${o.employerType}`, { city: o.city || '' }).replace(/\s+(in|en)\s*$/, '').trim();
}

/** "$35/hour" or "$280/day". */
export function payText(o: Pick<JobOpening, 'payAmount' | 'payUnit'>, t: T): string {
    return t(`jobs.pay.${o.payUnit}`, { amount: formatMoney(o.payAmount).replace(/\.00$/, '') });
}

/** "Pembroke Pines, FL · 3.2 mi", skipping what is missing. */
export function placeText(o: Pick<JobOpening, 'city' | 'state' | 'distanceMiles'>): string {
    const place = [o.city, o.state].filter(Boolean).join(', ');
    const miles = o.distanceMiles != null && Number.isFinite(o.distanceMiles) ? `${Math.round(o.distanceMiles * 10) / 10} mi` : '';
    return [place, miles].filter(Boolean).join(' · ');
}

/** Nearest first; those without a distance go last. */
export function sortByDistance<T extends Pick<JobOpening, 'distanceMiles'>>(list: T[]): T[] {
    const d = (o: T) => (o.distanceMiles != null && Number.isFinite(o.distanceMiles) ? o.distanceMiles : Number.POSITIVE_INFINITY);
    return [...list].sort((a, b) => d(a) - d(b));
}

// ── When ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const ymd = (v?: string | null): Date | null => {
    const m = (v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/** "8am", "8:30am" in English; "08:00" in the other languages. Empty for anything that is not `HH:mm`. */
export function timeText(hhmm: string | null | undefined, locale: string): string {
    const m = (hhmm ?? '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return '';
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!locale.startsWith('en')) return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${min ? `:${String(min).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

/** "8am–5pm", or empty without both times. */
export function hoursText(o: Pick<JobOpening, 'startTime' | 'endTime'>, locale: string): string {
    const a = timeText(o.startTime, locale);
    const b = timeText(o.endTime, locale);
    return a && b ? `${a}–${b}` : '';
}

/** Length of the shift in hours (overnight counts), to the half hour. Null without both times. */
export function shiftHours(o: Pick<JobOpening, 'startTime' | 'endTime'>): number | null {
    const a = (o.startTime ?? '').match(/^(\d{1,2}):(\d{2})/);
    const b = (o.endTime ?? '').match(/^(\d{1,2}):(\d{2})/);
    if (!a || !b) return null;
    let mins = Number(b[1]) * 60 + Number(b[2]) - (Number(a[1]) * 60 + Number(a[2]));
    if (mins <= 0) mins += 24 * 60;
    return Math.round(mins / 30) / 2;
}

const dayName = (d: Weekday, locale: string, style: 'short' | 'long' = 'short') =>
    new Date(2024, 0, 1 + WEEK.indexOf(d)).toLocaleDateString(locale, { weekday: style });

/** "Sat–Sun" (three or more in a row become a range), "Mon, Wed, Fri", or "Every day". */
export function daysText(days: Weekday[] | null | undefined, locale: string, everyDay: string): string {
    const list = WEEK.filter((d) => days?.includes(d));
    if (list.length === 0) return '';
    if (list.length === 7) return everyDay;
    const idx = list.map((d) => WEEK.indexOf(d));
    const run = idx.length >= 2 && idx[idx.length - 1] - idx[0] === idx.length - 1;
    return run && idx.length >= 3
        ? `${dayName(list[0], locale)}–${dayName(list[list.length - 1], locale)}`
        : list.map((d) => dayName(d, locale)).join(', ');
}

/** "Fri, Dec 14" (one day) or "Dec 14 – Dec 20" (several). Empty without dates. */
export function datesText(o: Pick<JobOpening, 'startsOn' | 'endsOn'>, locale: string, long = false): string {
    const a = ymd(o.startsOn);
    const b = ymd(o.endsOn);
    if (!a) return '';
    const md = { month: 'short', day: 'numeric' } as const;
    if (b && b.getTime() !== a.getTime()) return `${a.toLocaleDateString(locale, md)} – ${b.toLocaleDateString(locale, md)}`;
    return a.toLocaleDateString(locale, long ? { weekday: 'long', ...md } : { weekday: 'short', ...md });
}

/** `today` / `tomorrow` for a start date that is one of them. */
export function relativeDay(startsOn: string | null | undefined, now: Date = new Date()): 'today' | 'tomorrow' | null {
    const d = ymd(startsOn);
    if (!d) return null;
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diff = Math.round((d.getTime() - t0) / 86400000);
    return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : null;
}

/** Calendar days left to apply: 0 is the last day, negative once it passed. Null without a deadline. */
export function daysLeft(applyBy: string | null | undefined, now: Date = new Date()): number | null {
    const d = ymd(applyBy);
    if (!d) return null;
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return Math.round((d.getTime() - t0) / 86400000);
}

/** The "when" in one line for the list: "Fri, Dec 14 · 8am–5pm", "Sat–Sun · 8am–4pm". The shop's own text when nothing is structured. */
export function whenText(o: JobOpening, locale: string, everyDay: string): string {
    const days = daysText(o.days, locale, everyDay);
    const dates = datesText(o, locale);
    const hours = hoursText(o, locale);
    // The hours: the structured ones, else the shop's own words ("08:00 AM – 05:00 PM (Mon–Fri)").
    const line = [days || dates, hours || (days || dates ? o.schedule : '')].filter(Boolean).join(' · ');
    return line || o.schedule;
}

// ── Search and filters ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface JobFilters {
    type: JobEmployerType | null;
    unit: JobPayUnit | null;
    /** Farthest the opening may be, in miles. */
    maxMiles: number | null;
    /** One of the specialties the openings on the board ask for. */
    specialty: string | null;
    /** How soon it starts: today, in the next 7 days, in the next 30. */
    when: JobWhen | null;
    /** The most years of experience the technician has to have: 0 is "no experience asked". */
    maxExperience: number | null;
    /** `none`: only the openings that ask for no certification. */
    certs: 'none' | null;
    /** Whether the technician already applied: `no` hides the ones applied to, `yes` shows only those. */
    applied: 'yes' | 'no' | null;
    /** `yes`: only the openings the technician dismissed ("not interested"), kept apart so they can be brought back; otherwise those are left out. */
    dismissed: 'yes' | null;
}
export type JobWhen = 'today' | 'week' | 'month';
export const NO_JOB_FILTERS: JobFilters = { type: null, unit: null, maxMiles: null, specialty: null, when: null, maxExperience: null, certs: null, applied: null, dismissed: null };

/** How many filters are on (the search words do not count: they show in the field). */
export function countJobFilters(f: JobFilters): number {
    return [f.type, f.unit, f.maxMiles, f.specialty, f.when, f.maxExperience, f.certs, f.applied, f.dismissed].filter((x) => x !== null).length;
}

/** The distinct specialties of the openings, A to Z: the choices of the specialty filter. */
export function specialtiesOf(items: Pick<JobOpening, 'specialty'>[]): string[] {
    return [...new Set(items.map((o) => o.specialty?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
}

const WHEN_DAYS: Record<JobWhen, number> = { today: 0, week: 7, month: 30 };

/** By words (name, role, city, specialty, certification) and by the filters. An opening without a distance is not cut by the distance. */
/**
 * An opening that should no longer be listed even if the server still sends it: past its `expiresAt`, past its `applyBy`, or whose
 * work dates (the end date, else the start date) are already behind us. The board must never show yesterday's job.
 */
export function isStaleOpening(o: Pick<JobOpening, 'expiresAt' | 'applyBy' | 'startsOn' | 'endsOn'>, now: Date = new Date()): boolean {
    const exp = Date.parse(o.expiresAt);
    if (!Number.isNaN(exp) && exp < now.getTime()) return true;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const deadline = ymd(o.applyBy);
    const worked = ymd(o.endsOn ?? o.startsOn);
    return (deadline !== null && deadline.getTime() < today) || (worked !== null && worked.getTime() < today);
}

export function filterOpenings<T extends JobOpening>(items: T[], query: string, f: JobFilters, now: Date = new Date()): T[] {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((o) => {
        if (isStaleOpening(o, now)) return false;
        if (f.type && o.employerType !== f.type) return false;
        if (f.unit && o.payUnit !== f.unit) return false;
        if (f.maxMiles !== null && o.distanceMiles != null && o.distanceMiles > f.maxMiles) return false;
        if (f.specialty && o.specialty?.trim() !== f.specialty) return false;
        // An opening without a start date is not cut by "when"; one that already started is still open if it has not ended.
        if (f.when) {
            const start = ymd(o.startsOn);
            if (start) {
                const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                const away = Math.round((start.getTime() - t0) / 86400000);
                const end = ymd(o.endsOn);
                const running = away < 0 && !!end && end.getTime() >= t0;
                if (!running && (away < 0 || away > WHEN_DAYS[f.when])) return false;
            }
        }
        if (f.maxExperience !== null && (o.experienceYears ?? 0) > f.maxExperience) return false;
        if (f.certs === 'none' && (o.certifications?.length ?? 0) > 0) return false;
        if (f.applied === 'yes' && !o.applied) return false;
        if (f.applied === 'no' && o.applied) return false;
        if (words.length === 0) return true;
        const hay = [o.employerName ?? '', o.title, o.city, o.state, o.specialty, ...(o.certifications ?? [])].filter(Boolean).join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
    });
}
