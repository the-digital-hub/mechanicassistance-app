import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { activeLiveActivityIds } from '@/modules/live-activity';
import { applyLiveActivityEvent, endAllLiveActivities, labelsFor, liveStatusOf, startLiveActivityTokenSync } from '@/lib/liveActivity/liveActivity';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Keeps the iOS Live Activity (lock screen card, MA-703) of the request the customer is following. It starts when the
 * technician heads out (the server's card has no earlier state), moves with each progress event, and ends with the
 * service. Once the activity exists the server updates it by itself through APNs, even with the app closed; this only
 * covers the start, the app-open updates and the end. Renders nothing; on Android and on phones without the widget it
 * does nothing.
 */
export function LiveActivitySync() {
    const { user } = useUser();
    const { lastMessage } = useSocket();
    const { t } = useTranslation();
    const isCustomer = user?.role === 'user';

    useEffect(() => {
        if (isCustomer) startLiveActivityTokenSync();
    }, [isCustomer]);

    useEffect(() => {
        if (!isCustomer || lastMessage?.type !== 'assistance_update') return;
        const payload = lastMessage.payload as { id?: unknown; requestId?: unknown; status?: unknown; counterpartName?: unknown } | undefined;
        const status = liveStatusOf(payload?.status);
        const requestId = payload?.id ?? payload?.requestId;
        if (!status || typeof requestId !== 'string') return;
        const name = typeof payload?.counterpartName === 'string' ? payload.counterpartName.trim().split(/\s+/)[0] : undefined;
        void applyLiveActivityEvent({ requestId, status, counterpartName: name, labels: labelsFor(t) });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lastMessage]);

    // Signing out: nobody else who picks up this phone should see this person's cards.
    const hadUser = useRef(false);
    useEffect(() => {
        if (user) {
            hadUser.current = true;
        } else if (hadUser.current) {
            hadUser.current = false;
            void endAllLiveActivities(activeLiveActivityIds());
        }
    }, [user]);

    return null;
}
