import { useFocusEffect } from 'expo-router';
import React from 'react';

import { useSocket } from '@/context/SocketContext';
import { SCOPE_CHANGE_LIVE } from '@/lib/parts';
import { ScopeChange, scopeChangeDAO } from '@/lib/dao/ScopeChangeDAO';

/**
 * The price change the provider proposed on this job, while it waits for the owner. Reloads on focus and when the server says
 * (`assistance_update` with `reason: scope_change_*`), and counts down to `expiresAt` so the card goes away by itself.
 */
export function useScopeChange(requestId: string | undefined, enabled: boolean): { change: ScopeChange | null; currentTotal: number | null; secondsLeft: number | null; reload: () => Promise<void> } {
    const { lastMessage } = useSocket();
    const live = SCOPE_CHANGE_LIVE && enabled && !!requestId;
    const [change, setChange] = React.useState<ScopeChange | null>(null);
    const [currentTotal, setCurrentTotal] = React.useState<number | null>(null);
    const [now, setNow] = React.useState(() => Date.now());

    const reload = React.useCallback(async () => {
        if (!live || !requestId) return;
        try {
            const found = await scopeChangeDAO.getPending(requestId);
            setChange(found.change);
            setCurrentTotal(found.currentTotal);
        } catch {
            /* keep what is on screen */
        }
    }, [live, requestId]);

    useFocusEffect(React.useCallback(() => { void reload(); }, [reload]));
    React.useEffect(() => {
        const p = lastMessage?.type === 'assistance_update' ? lastMessage.payload : null;
        if (!p || (p.id ?? p.requestId) !== requestId) return;
        if (typeof p.reason === 'string' && p.reason.startsWith('scope_change')) void reload();
    }, [lastMessage, requestId, reload]);

    const expiresMs = change?.expiresAt ? Date.parse(change.expiresAt) : NaN;
    React.useEffect(() => {
        if (!change || Number.isNaN(expiresMs)) return undefined;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [change, expiresMs]);

    const secondsLeft = change && !Number.isNaN(expiresMs) ? Math.max(0, Math.ceil((expiresMs - now) / 1000)) : null;
    React.useEffect(() => {
        if (change && secondsLeft === 0) void reload();
    }, [change, secondsLeft, reload]);

    return { change: change && secondsLeft !== 0 ? change : null, currentTotal, secondsLeft, reload };
}
