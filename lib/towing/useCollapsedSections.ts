import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'towing.dashboard.collapsed.v1';

/**
 * Which sections of the tow dashboard the provider folded, kept per account so it survives closing the app. Every section starts open;
 * folding one is a choice of the person, never of the screen.
 */
export function useCollapsedSections(scope: string | undefined): { isCollapsed: (id: string) => boolean; toggle: (id: string) => void } {
    const [collapsed, setCollapsed] = useState<string[]>([]);

    useEffect(() => {
        setCollapsed([]);
        if (!scope) return;
        let alive = true;
        AsyncStorage.getItem(`${KEY}.${scope}`)
            .then((raw) => {
                if (!alive || !raw) return;
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) setCollapsed(parsed.filter((id): id is string => typeof id === 'string'));
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [scope]);

    const toggle = useCallback((id: string) => {
        setCollapsed((current) => {
            const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
            if (scope) AsyncStorage.setItem(`${KEY}.${scope}`, JSON.stringify(next)).catch(() => undefined);
            return next;
        });
    }, [scope]);

    return { isCollapsed: (id: string) => collapsed.includes(id), toggle };
}
