import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { jobOpeningDAO } from '../dao/JobOpeningDAO';
import { apiErrorCode } from '../payments/cardRequired';
import { sortByDistance, type JobOpening } from './index';

const SEEN_KEY = 'jobs:seenIds';
const ASKED_KEY = 'jobs:alertsAsked';
const DISMISSED_KEY = 'jobs:dismissedIds';

async function loadSeen(): Promise<string[]> {
    try {
        const raw = await AsyncStorage.getItem(SEEN_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

/** How many openings were not seen yet (and not applied to): the profile row's "New". */
export function countNew(items: Pick<JobOpening, 'id' | 'applied'>[], seen: string[]): number {
    return items.filter((o) => !o.applied && !seen.includes(o.id)).length;
}

/**
 * The openings the technician crossed out ("not interested"): kept on this phone, out of the list until they are brought back from
 * the "Dismissed" filter. Read again whenever the board comes into view.
 */
export function useDismissedJobs(): { dismissed: string[]; dismiss: (id: string) => void; restore: (id: string) => void } {
    const [dismissed, setDismissed] = useState<string[]>([]);
    useFocusEffect(useCallback(() => {
        let alive = true;
        AsyncStorage.getItem(DISMISSED_KEY).then((raw) => {
            const list = raw ? JSON.parse(raw) : [];
            if (alive && Array.isArray(list)) setDismissed(list.filter((x): x is string => typeof x === 'string'));
        }).catch(() => undefined);
        return () => { alive = false; };
    }, []));
    const save = useCallback((next: string[]) => {
        setDismissed(next);
        AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(next)).catch(() => undefined);
    }, []);
    const dismiss = useCallback((id: string) => save([...new Set([...dismissed, id])]), [dismissed, save]);
    const restore = useCallback((id: string) => save(dismissed.filter((x) => x !== id)), [dismissed, save]);
    return { dismissed, dismiss, restore };
}

export interface JobOpenings {
    /** Nearest first. */
    items: JobOpening[];
    loading: boolean;
    failed: boolean;
    /** The backend finds openings around the technician's base address, and they have none yet (409 `job_board_base_location_missing`). */
    noBaseLocation: boolean;
    newCount: number;
    reload: () => void;
    /** The openings on screen count as seen. */
    markSeen: () => void;
}

/** The job board's list, reloaded whenever its screen comes into focus. */
export function useJobOpenings(enabled: boolean): JobOpenings {
    const [items, setItems] = useState<JobOpening[]>([]);
    const [seen, setSeen] = useState<string[]>([]);
    const [loading, setLoading] = useState(enabled);
    const [failed, setFailed] = useState(false);
    const [noBaseLocation, setNoBaseLocation] = useState(false);

    const load = useCallback(async () => {
        if (!enabled) { setLoading(false); return; }
        try {
            const [list, s] = await Promise.all([jobOpeningDAO.list(), loadSeen()]);
            setItems(sortByDistance(list));
            setSeen(s);
            setFailed(false);
            setNoBaseLocation(false);
        } catch (e) {
            const noBase = apiErrorCode(e) === 'job_board_base_location_missing';
            setNoBaseLocation(noBase);
            setFailed(!noBase);
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useFocusEffect(useCallback(() => { void load(); }, [load]));

    const markSeen = useCallback(() => {
        const ids = items.map((o) => o.id);
        setSeen(ids);
        AsyncStorage.setItem(SEEN_KEY, JSON.stringify(ids)).catch(() => undefined);
    }, [items]);

    return { items, loading, failed, noBaseLocation, newCount: countNew(items, seen), reload: () => { void load(); }, markSeen };
}

/** The alerts switch: server side (the backend sends the push), with the change shown at once and undone if it fails. */
export function useJobAlerts(enabled: boolean): { on: boolean | null; set: (on: boolean) => Promise<void> } {
    const [on, setOn] = useState<boolean | null>(null);

    // Asked again on every focus: the switch is changed in Settings while the dashboard stays mounted.
    useFocusEffect(useCallback(() => {
        if (!enabled) return;
        let alive = true;
        jobOpeningDAO.getAlerts().then((v) => { if (alive) setOn(v); }).catch(() => { if (alive) setOn(false); });
        return () => { alive = false; };
    }, [enabled]));

    const set = useCallback(async (next: boolean) => {
        const before = on;
        // Turning them off is where the job board asks again the next time it is opened.
        if (!next) resetAlertsAsked();
        setOn(next);
        try {
            setOn(await jobOpeningDAO.setAlerts(next));
        } catch {
            setOn(before);
        }
    }, [on]);

    return { on, set };
}

/** Whether the "want alerts?" line was already answered (turned on or "Not now"): asked once. */
export async function alertsAsked(): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(ASKED_KEY)) === '1';
    } catch {
        return true;
    }
}

/** The question is asked again: the alerts were turned off. */
export function resetAlertsAsked(): void {
    AsyncStorage.removeItem(ASKED_KEY).catch(() => undefined);
}

export function markAlertsAsked(): void {
    AsyncStorage.setItem(ASKED_KEY, '1').catch(() => undefined);
}
