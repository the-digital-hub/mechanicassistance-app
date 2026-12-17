import type { ImperativeRouter as Router } from 'expo-router';
import type { TFunction } from 'i18next';
import { ApiError } from '@/lib/api/types';
import type { OpenWork } from '@/lib/dao/interfaces';
import { appAlert } from '@/lib/ui/appAlert';

/** Where the mechanic's blocking service stands (users-service `findBlockingJob`). */
export type BlockingJobStage =
    | 'on_the_way'
    | 'on_site'
    | 'in_progress'
    | 'awaiting_confirmation'
    | 'live_video_call';

const STAGES: readonly BlockingJobStage[] = [
    'on_the_way',
    'on_site',
    'in_progress',
    'awaiting_confirmation',
    'live_video_call',
];

export interface BlockingJob {
    appointmentId: string;
    stage: BlockingJobStage;
}

/**
 * The service that stopped a role switch, read from the 409
 * `ROLE_SWITCH_BLOCKED_BY_ACTIVE_JOB`. `null` for any other error, including
 * the old `ACTIVE_JOBS` 409 without details.
 */
export function blockingJobOf(err: unknown): BlockingJob | null {
    if (!(err instanceof ApiError) || err.statusCode !== 409) return null;
    const body = err.apiError as { code?: unknown; details?: Record<string, unknown> } | null;
    if (body?.code !== 'ROLE_SWITCH_BLOCKED_BY_ACTIVE_JOB') return null;
    const id = body.details?.appointmentId;
    const stage = body.details?.stage;
    if (typeof id !== 'string') return null;
    return {
        appointmentId: id,
        stage: STAGES.includes(stage as BlockingJobStage) ? (stage as BlockingJobStage) : 'in_progress',
    };
}

/** Message for a blocked switch: names the stage when the backend said it. */
export function blockedMessage(err: unknown, t: TFunction): string {
    const job = blockingJobOf(err);
    if (!job) return t('profile.switchRole.activeJobsMessage');
    return t('profile.switchRole.blockedMessage', { stage: t(`profile.switchRole.stage_${job.stage}`) });
}

/** Alert for a blocked switch, with a button to open the service when known. */
export function alertRoleSwitchBlocked(err: unknown, t: TFunction, router: Router): void {
    const job = blockingJobOf(err);
    appAlert(
        t('profile.switchRole.activeJobsTitle'),
        blockedMessage(err, t),
        job
            ? [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                      text: t('profile.switchRole.blockedOpen'),
                      onPress: () =>
                          router.push({ pathname: '/appointments/[id]', params: { id: job.appointmentId } }),
                  },
              ]
            : undefined,
    );
}

/** Reminder of what the role just left still has open. Nothing when empty. */
export function alertOpenWork(openWork: OpenWork | undefined, t: TFunction, locale?: string): void {
    if (!openWork) return;
    const lines: string[] = [];
    const next = openWork.upcomingMechanicJobs[0];
    // Alone, the open requests get a block with their number (it was lost inside the sentence); next to a job, the block is the job's.
    const ownerOnly = openWork.ownerRequestsOpen > 0 && !next;
    if (openWork.ownerRequestsOpen > 0) {
        lines.push(ownerOnly
            ? t('profile.switchRole.ownerRequestsWait', { count: openWork.ownerRequestsOpen })
            : t('profile.switchRole.ownerRequestsOpen', { count: openWork.ownerRequestsOpen }));
    }
    let highlight: { label: string; value: string; sub?: string; stat?: string; icon?: string; rows?: { label: string; value: string }[] } | undefined;
    if (next) {
        const when = next.date ? new Date(next.date) : null;
        if (when && !Number.isNaN(when.getTime())) {
            // The day and the hour are the point of the message: they get their own block, not a place inside the sentence.
            highlight = {
                label: t('profile.switchRole.upcomingLabel'),
                value: when.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
                sub: when.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
                icon: 'calendar-outline',
                rows: [
                    { label: t('profile.switchRole.rowDate'), value: when.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) },
                    { label: t('profile.switchRole.rowTime'), value: when.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) },
                ],
            };
            lines.push(t('profile.switchRole.upcomingMechanicJobSwitch'));
        } else {
            // No date to show: the block still says what is waiting and in which role, and the sentence says what to do about it.
            highlight = {
                label: t('profile.switchRole.upcomingLabel'),
                value: t('profile.switchRole.upcomingNoDateValue'),
                icon: 'construct-outline',
            };
            lines.push(t('profile.switchRole.upcomingMechanicJobNoDate'));
        }
    }
    if (ownerOnly) {
        highlight = {
            label: t('profile.switchRole.ownerLabel'),
            value: t('profile.switchRole.ownerRowOpen'),
            stat: String(openWork.ownerRequestsOpen),
            icon: 'clipboard-outline',
        };
    }
    // Open requests alone are not a warning: they say who is waiting for the owner, with a "swap" glyph for the role they live in.
    const options = highlight ? { highlight, ...(ownerOnly ? { icon: 'swap-horizontal-outline' } : {}) } : undefined;
    if (lines.length > 0) appAlert(t(ownerOnly ? 'profile.switchRole.ownerWaitTitle' : 'profile.switchRole.openWorkTitle'), lines.join('\n\n'), undefined, options);
}
