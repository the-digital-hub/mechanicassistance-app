import { apiClient } from '../api/apiClient';

export type PushPlatform = 'ios' | 'android';

export interface RegisterDeviceInput {
    /** FCM registration token from `messaging().getToken()` (iOS included). */
    token: string;
    platform: PushPlatform;
    /** App language, e.g. 'es' — picks the language of the notification text. */
    locale?: string;
    appVersion?: string;
}

export interface RegisterLiveActivityInput {
    requestId: string;
    /** The activity's own token (`Activity.pushToken`, lowercase hex) — not the FCM one. */
    pushToken: string;
    /** `development` for dev-client builds (sandbox APNs), `production` otherwise. */
    environment?: 'development' | 'production';
}

/** The phone as the backend saved it. The token is deliberately not echoed. */
export interface RegisteredDevice {
    id: string;
    platform: PushPlatform;
    locale: string;
    appVersion: string | null;
    /** UTC, ISO 8601. */
    lastSeenAt: string;
}

/** One notification from the backend inbox (notifications-service). */
export interface InboxItem {
    id: string;
    /** new_request, mechanic_found, offer_accepted, request_status, request_canceled, video_call. */
    kind: string;
    title: string;
    body: string;
    requestId?: string;
    appointmentId?: string;
    status?: string;
    /** Only on the notices of a confirmed request (MA-634); validate with `parseCard`. */
    card?: { stage: string; tone: string; step?: number; steps?: number };
    /** UTC, ISO 8601. */
    createdAt: string;
    read: boolean;
}

export interface InboxPage {
    /** Newest first. */
    items: InboxItem[];
    /** Arrived since the app was last opened — the number on the app icon. */
    unseen: number;
    /** All notifications of the current role, not only this page. Missing on older backends. */
    total?: number;
    /** Not read yet, in all — the "Unread" counter and the bell. Missing on older backends. */
    unread?: number;
}

/**
 * Push notification registration (notifications-service, through the gateway
 * at /api/notifications/devices). The backend decides what to push and when;
 * the app only says which phone should receive it.
 */
class NotificationDAO {
    /** Registers or refreshes this phone for the signed-in person. Idempotent. */
    async registerDevice(input: RegisterDeviceInput): Promise<RegisteredDevice> {
        return apiClient.post<RegisteredDevice>('/api/notifications/devices', input);
    }

    /**
     * Stops pushes to this phone for the signed-in person. Needs the access
     * token, so it has to run before the session is cleared. The token goes in
     * the body, not the URL, to keep it out of access logs.
     */
    async unregisterDevice(token: string): Promise<boolean> {
        const result = await apiClient.delete<{ removed: boolean }>(
            '/api/notifications/devices',
            { token },
        );
        return result.removed;
    }

    /**
     * Tells the backend which Live Activity token follows a request, so the lock screen card is updated with the
     * app closed. Call it on start and on every new token; repeating the same one is harmless.
     */
    async registerLiveActivity(input: RegisterLiveActivityInput): Promise<void> {
        await apiClient.post('/api/notifications/live-activities', input);
    }

    /** Stops updating one Live Activity (it ended or was dismissed). The token goes in the body, not the URL. */
    async unregisterLiveActivity(pushToken: string): Promise<boolean> {
        const result = await apiClient.delete<{ removed: boolean }>('/api/notifications/live-activities', { pushToken });
        return result.removed;
    }

    /** The signed-in person's notifications, newest first, text in `locale`. */
    async listInbox(
        opts: { locale?: string; before?: string; limit?: number; unread?: boolean } = {},
    ): Promise<InboxPage> {
        return apiClient.get<InboxPage>('/api/notifications/inbox', opts);
    }

    /** The app was opened: clears the number on the icon for the next push. */
    async markSeen(): Promise<void> {
        await apiClient.post('/api/notifications/inbox/seen', {});
    }

    /** Marks every notification read (and seen). Answers how many changed. */
    async markRead(): Promise<number> {
        const result = await apiClient.post<{ marked: number }>('/api/notifications/inbox/read', {});
        return result.marked;
    }

    /**
     * Deletes notifications from the inbox for good, on every phone. Ids that
     * are not the caller's or were already deleted are skipped. Answers how
     * many were deleted.
     */
    async deleteInbox(ids: string[]): Promise<number> {
        const result = await apiClient.post<{ deleted: number }>('/api/notifications/inbox/delete', { ids });
        return result.deleted;
    }

    /**
     * Deletes every notification of the current role on the backend (only the
     * unread ones with `onlyUnread`), not just the loaded page.
     */
    async deleteAllInbox(onlyUnread: boolean): Promise<number> {
        const result = await apiClient.post<{ deleted: number }>('/api/notifications/inbox/delete', {
            all: true,
            onlyUnread,
        });
        return result.deleted;
    }
}

export const notificationDAO = new NotificationDAO();
