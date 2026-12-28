import { useEffect, useState } from 'react';

import { hasPreCallConsent } from '@/lib/video/consent';

/**
 * Has this person already gone into the call (on this phone)? Accepting the conditions is the proof: it happens right before
 * entering. The other side may have started the call, and that is still "Join" for someone who never went in; "Rejoin" is
 * only for who came out and goes back.
 */
export function useEnteredCall(appointmentId: string | undefined, role: 'owner' | 'mechanic', enabled: boolean): boolean {
    const [entered, setEntered] = useState(false);
    useEffect(() => {
        if (!enabled || !appointmentId) {
            setEntered(false);
            return;
        }
        let cancelled = false;
        hasPreCallConsent(appointmentId, role)
            .then((c) => { if (!cancelled) setEntered(!!c); })
            .catch(() => undefined);
        return () => { cancelled = true; };
    }, [appointmentId, role, enabled]);
    return entered;
}
