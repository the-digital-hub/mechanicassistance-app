import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import i18n from '@/lib/i18n';

import { routeIsCurrent, showInAppBanner } from './inAppAlerts';

export type NewRequestKind = 'towing' | 'locksmith';

/**
 * The alert for a request that appears in a provider's feed while the app is open: the small banner on screen, with the bell and the vibration
 * the person chose in Settings. It does not wait for the server's push: a tow or locksmith provider runs as the account's own role, so the push
 * for a new request may not reach the phone, and the live connection announces new requests only to the technicians' room.
 *
 * The first list read only sets what is already there (no alert for what the person could already see); after that, each request not seen
 * before gets one alert. The alert's id is the push's own (`new_request:<id>`), so a request that arrives both ways rings once.
 */
export function useNewRequestAlert(items: readonly { id: string }[], loading: boolean, enabled: boolean, kind: NewRequestKind): void {
    const pathname = usePathname();
    const pathnameRef = useRef(pathname);
    pathnameRef.current = pathname;
    const known = useRef<Set<string> | null>(null);

    useEffect(() => {
        if (!enabled) {
            known.current = null;
            return;
        }
        if (loading) return;
        if (known.current === null) {
            known.current = new Set(items.map((r) => r.id));
            return;
        }
        const seen = known.current;
        const fresh = items.filter((r) => !seen.has(r.id));
        if (!fresh.length) return;
        fresh.forEach((r) => seen.add(r.id));
        // One alert for the batch: several at once would ring several times for the same moment.
        const id = fresh[0].id;
        const route = { pathname: '/assist/[id]', params: { id } } as const;
        if (routeIsCurrent(route, pathnameRef.current)) return;
        void showInAppBanner({
            id: `new_request:${id}`,
            title: i18n.t(`inAppAlert.${kind === 'towing' ? 'newTowTitle' : 'newLocksmithTitle'}`),
            body: i18n.t(`inAppAlert.${kind === 'towing' ? 'newTowBody' : 'newLocksmithBody'}`),
            route,
        });
    }, [items, loading, enabled, kind]);
}
