import { useCallback, useEffect, useRef, useState } from 'react';

import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { ApiError } from '@/lib/api/types';
import type { MechanicStatus } from '@/lib/dao/interfaces';
import { userDAO } from '@/lib/dao/UserDAO';
import type { AvailabilityFailure } from '@/lib/towing/useTowingAvailability';

/**
 * The locksmith provider's own availability (MA-726), apart from the technician's and the tow provider's: `PATCH /users/:id/presence` with
 * `role: locksmith_manager`. The server owns the outcome, so what comes back is what is shown; another device changing it arrives as
 * `locksmith_status`.
 */
export function useLocksmithAvailability(): {
    status: MechanicStatus;
    updating: boolean;
    change: (next: MechanicStatus) => Promise<AvailabilityFailure | null>;
} {
    const { user, updateUser } = useUser();
    const { lastMessage } = useSocket();
    const userId = user?.id ?? null;
    const seed: MechanicStatus = user?.locksmithStatus ?? 'offline';
    const [status, setStatus] = useState<MechanicStatus>(seed);
    const [updating, setUpdating] = useState(false);
    const inFlight = useRef(false);
    const handled = useRef<unknown>(null);

    // Follows the account (the full profile can arrive after the cached one), except while a change of ours is in flight.
    useEffect(() => {
        if (!inFlight.current) setStatus(seed);
    }, [userId, seed]);

    useEffect(() => {
        if (lastMessage === handled.current) return;
        handled.current = lastMessage;
        if (lastMessage?.type !== 'locksmith_status' || inFlight.current) return;
        const next = lastMessage.payload?.status as MechanicStatus | undefined;
        if (next) setStatus(next);
    }, [lastMessage]);

    const change = useCallback(async (next: MechanicStatus): Promise<AvailabilityFailure | null> => {
        if (!userId || inFlight.current) return null;
        const previous = status;
        setStatus(next); // the choice reacts to the tap at once
        inFlight.current = true;
        setUpdating(true);
        try {
            const applied = await userDAO.setPresence(userId, next, 'locksmith_manager');
            setStatus(applied.status);
            await updateUser({ locksmithStatus: applied.status }, false);
            return null;
        } catch (error) {
            setStatus(previous);
            if (error instanceof ApiError && error.statusCode === 403) {
                const code = `${typeof error.apiError === 'string' ? error.apiError : ''} ${error.apiMessage}`.toLowerCase();
                return code.includes('suspend') ? 'suspended' : 'role';
            }
            return 'failed';
        } finally {
            inFlight.current = false;
            setUpdating(false);
        }
    }, [userId, status, updateUser]);

    return { status, updating, change };
}
