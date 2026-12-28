import React from 'react';

import { useSocket } from '@/context/SocketContext';
import { TowStage, towStageDAO, towStageFrom } from '@/lib/dao/TowStageDAO';

/**
 * Where the tow is, for the owner's timeline: null before the vehicle is hooked up (or when this is not a tow).
 * Read from the appointment's three times; the server announces each stage with `appointment_update` (carrying `towStage`), and the stage must be
 * read before taking `checked_in` as "the provider arrived": every stage keeps that status.
 */
export function useTowStage(appointmentId: string | undefined, enabled: boolean, status: string | undefined): TowStage | null {
    const { lastMessage } = useSocket();
    const [stage, setStage] = React.useState<TowStage | null>(null);
    const load = React.useCallback(() => {
        if (!enabled || !appointmentId) return;
        towStageDAO.times(appointmentId).then((times) => setStage(towStageFrom(times))).catch(() => undefined);
    }, [enabled, appointmentId]);
    React.useEffect(load, [load, status]);
    React.useEffect(() => {
        const payload = lastMessage?.payload as { id?: string; appointmentId?: string; towStage?: TowStage } | undefined;
        if (lastMessage?.type !== 'appointment_update' || !payload) return;
        if (payload.id !== appointmentId && payload.appointmentId !== appointmentId) return;
        // The event already says the stage; the times are read again for the rest.
        if (payload.towStage) setStage(payload.towStage);
        load();
    }, [lastMessage, appointmentId, load]);
    return stage;
}
