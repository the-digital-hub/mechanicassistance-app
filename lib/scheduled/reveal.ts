import { READY_WINDOW_HOURS } from './timing';

/**
 * A scheduled job that is still far away keeps the customer's address, the client's name and the way to reach them hidden, so the two
 * sides cannot take the job outside the app. They open this many hours before the booked arrival.
 */
export const REVEAL_HOURS_BEFORE = READY_WINDOW_HOURS;

interface RevealJob {
    type?: string | null;
    assistanceType?: string | null;
    date?: string | null;
    startNow?: boolean | null;
    status?: string | null;
}

/** The moment the address and the client open for this job; null when it is not a scheduled job with a booked time. */
export function detailsOpenAt(job: RevealJob | null | undefined): Date | null {
    if (!job || job.startNow) return null;
    if ((job.assistanceType ?? job.type) !== 'scheduled' && job.type !== 'scheduled') return null;
    if (!job.date) return null;
    const at = new Date(job.date);
    if (isNaN(at.getTime())) return null;
    return new Date(at.getTime() - REVEAL_HOURS_BEFORE * 3600 * 1000);
}

/** Is the technician still too early to see the address and the client? Only while the job is confirmed and not started. */
export function detailsLocked(job: RevealJob | null | undefined, now: number = Date.now()): boolean {
    if (!['accepted', 'scheduled'].includes(job?.status ?? '')) return false;
    const opens = detailsOpenAt(job);
    return !!opens && now < opens.getTime();
}
