import { notificationDAO } from '../dao/NotificationDAO';
import { endLiveActivity, liveActivitySupported, onLiveActivityPushToken, startLiveActivity, updateLiveActivity } from '../../modules/live-activity';

/**
 * The order Live Activity (lock screen + Dynamic Island, MA-703). The card is drawn by the MALiveActivity widget
 * extension; the server (notifications-service) updates it through APNs once the activity's push token is registered.
 * Everything here is best-effort and silent: a phone that cannot show it simply does nothing.
 */

/** What the widget decodes; the same values notifications-service pushes. */
export type LiveStatus = 'en_route' | 'arrived' | 'started' | 'completed' | 'canceled' | 'redirected';

const BY_ASSISTANCE_STATUS: Readonly<Record<string, LiveStatus>> = {
    'en route': 'en_route',
    arrived: 'arrived',
    started: 'started',
    completed: 'completed',
    canceled: 'canceled',
    cancelled: 'canceled',
};

/** `assistance_update` status → what the card shows, or null when it is none of its states. */
export function liveStatusOf(status: unknown): LiveStatus | null {
    return typeof status === 'string' ? (BY_ASSISTANCE_STATUS[status] ?? null) : null;
}

/** After these nothing else will happen: the card goes away. */
export function isEndingStatus(status: LiveStatus): boolean {
    return status === 'completed' || status === 'canceled' || status === 'redirected';
}

/** The widget reads its texts from here (the push cannot carry them): one per status plus "Step x of y" with %1$d / %2$d. */
export function labelsFor(t: (key: string) => string): Record<string, string> {
    return {
        en_route: t('liveActivity.en_route'),
        arrived: t('liveActivity.arrived'),
        started: t('liveActivity.started'),
        completed: t('liveActivity.completed'),
        canceled: t('liveActivity.canceled'),
        redirected: t('liveActivity.redirected'),
        step: t('liveActivity.step'),
    };
}

/** A token only works against its own APNs: dev-client builds talk to the sandbox one. */
export function apnsEnvironment(): 'development' | 'production' {
    return __DEV__ ? 'development' : 'production';
}

const tokens = new Map<string, string>();
let listening = false;

/** Registers every token ActivityKit gives (a new one can arrive while the card lives). Safe to call more than once. */
export function startLiveActivityTokenSync(): void {
    if (listening) return;
    listening = true;
    onLiveActivityPushToken(({ requestId, token }) => {
        tokens.set(requestId, token);
        notificationDAO
            .registerLiveActivity({ requestId, pushToken: token, environment: apnsEnvironment() })
            .catch((err) => console.warn('[liveActivity] registration failed:', (err as Error).message));
    });
}

export interface LiveActivityEvent {
    requestId: string;
    status: LiveStatus;
    counterpartName?: string | null;
    labels: Record<string, string>;
    /** Unix seconds; the server ignores an update older than the last one. */
    at?: number;
}

/** A progress update of a request the person follows: starts the card, moves it, or ends it. */
export async function applyLiveActivityEvent(event: LiveActivityEvent): Promise<void> {
    if (!liveActivitySupported()) return;
    const updatedAt = event.at ?? Math.floor(Date.now() / 1000);
    if (isEndingStatus(event.status)) {
        await updateLiveActivity(event.requestId, event.status, updatedAt);
        await endLiveActivity(event.requestId);
        await forgetToken(event.requestId);
        return;
    }
    await startLiveActivity({
        requestId: event.requestId,
        counterpartName: event.counterpartName,
        labels: event.labels,
        status: event.status,
        updatedAt,
    });
}

async function forgetToken(requestId: string): Promise<void> {
    const token = tokens.get(requestId);
    tokens.delete(requestId);
    if (!token) return;
    try {
        await notificationDAO.unregisterLiveActivity(token);
    } catch (err) {
        console.warn('[liveActivity] unregistration failed:', (err as Error).message);
    }
}

/** Sign-out: the cards of this person must not keep being updated on a phone someone else may use. */
export async function endAllLiveActivities(ids: string[]): Promise<void> {
    await Promise.all(ids.map(async (id) => {
        await endLiveActivity(id);
        await forgetToken(id);
    }));
}
