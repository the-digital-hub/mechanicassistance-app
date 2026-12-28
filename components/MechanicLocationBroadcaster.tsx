import React from 'react';

import { useAppointments } from '@/context/AppointmentsContext';
import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { useMechanicLocationBroadcast } from '@/hooks/useMechanicLocationBroadcast';
import { partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { PARTS_APPROVAL_LIVE } from '@/lib/parts';
import { onPartsRunChanged } from '@/lib/parts/partsRunSignal';

/**
 * Shares the mechanic's position for the job they are driving to or working on,
 * whatever screen they are on. Mounted once in the tabs layout: leaving the
 * appointment detail used to freeze the owner's map. Renders nothing.
 * It also follows the trip to the parts store: an `in_progress` job with an approved request the technician has
 * headed out for and not yet returned.
 */
export function MechanicLocationBroadcaster() {
    const { user } = useUser();
    const { appointments } = useAppointments();
    const { lastMessage } = useSocket();
    const isMechanic = user?.role === 'mechanic';
    const notVideo = (a: (typeof appointments)[number]) => (a.assistanceType ?? a.type) !== 'videocall';

    const onTheWay = isMechanic
        ? appointments.find((a) => notVideo(a) && (a.status === 'started' || (a.status === 'accepted' && !!a.departedAt)))
        : undefined;
    const working = isMechanic && !onTheWay ? appointments.find((a) => notVideo(a) && a.status === 'in_progress') : undefined;

    const [runForId, setRunForId] = React.useState<string | null>(null);
    const workingId = PARTS_APPROVAL_LIVE ? working?.id : undefined;
    const load = React.useCallback(() => {
        if (!workingId) return setRunForId(null);
        partsRequestDAO.getCurrent(workingId).then((r) => {
            // Extras (a locksmith's new keys…) have no store: there is no trip to follow.
            const out = !!r && r.kind !== 'extras' && r.status === 'approved' && !!r.departedAt && !r.returnedAt;
            setRunForId(out ? workingId : null);
        }).catch(() => undefined); // keep what we know: a lost signal must not stop the trip
    }, [workingId]);
    React.useEffect(() => { load(); }, [load]);
    React.useEffect(() => onPartsRunChanged(load), [load]);
    React.useEffect(() => {
        if (lastMessage?.type === 'parts_request_update' && lastMessage.payload?.appointmentId === workingId) load();
    }, [lastMessage, workingId, load]);

    const partsRun = !!working && runForId === working.id;
    const tracked = onTheWay ?? (partsRun ? working : undefined);

    useMechanicLocationBroadcast({
        appointmentId: tracked?.id ?? '',
        status: tracked?.status ?? 'pending',
        role: user?.role,
        departed: !!tracked?.departedAt,
        partsRun,
    });

    return null;
}
