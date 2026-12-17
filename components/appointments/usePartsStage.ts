import React from 'react';

import { useSocket } from '@/context/SocketContext';
import { partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { PARTS_APPROVAL_LIVE } from '@/lib/parts';

/** Where the technician's parts purchase is, for the owner's timeline: null when there is none (or it was turned down). */
export type PartsStage = 'waiting' | 'approved' | 'out' | 'bought' | null;

export function usePartsStage(appointmentId: string | undefined, enabled: boolean, status: string | undefined): PartsStage {
    const { lastMessage } = useSocket();
    const live = PARTS_APPROVAL_LIVE && enabled && !!appointmentId;
    const [stage, setStage] = React.useState<PartsStage>(null);
    const load = React.useCallback(() => {
        if (!live || !appointmentId) return;
        partsRequestDAO.getCurrent(appointmentId).then((r) => {
            // A locksmith's extras are not parts to buy: they have no store to go to, so there is no stage on the timeline.
            if (!r || r.kind === 'extras' || (r.status !== 'pending' && r.status !== 'approved')) return setStage(null);
            setStage(r.status === 'pending' ? 'waiting' : r.returnedAt ? 'bought' : r.departedAt ? 'out' : 'approved');
        }).catch(() => undefined);
    }, [live, appointmentId]);
    React.useEffect(load, [load, status]);
    React.useEffect(() => {
        if (lastMessage?.type === 'parts_request_update' && lastMessage.payload?.appointmentId === appointmentId) load();
    }, [lastMessage, appointmentId, load]);
    return stage;
}
