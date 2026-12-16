import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { connectDAO } from '@/lib/dao/ConnectDAO';
import { earningsDAO } from '@/lib/dao/EarningsDAO';
import type {
    AssistanceSummary,
    ConnectStatus,
    EarningsFilters,
    EarningsSummary,
    MechanicEarning,
    Payout,
} from '@/lib/dao/interfaces';

/** One earnings row with what the job was, when appointments-service could tell. */
export interface EarningRow extends MechanicEarning {
    job: AssistanceSummary | null;
}

/** The list of `GET /api/earnings/me` holds at most this many items. */
export const EARNINGS_PAGE_LIMIT = 200;

/** Joins each earning with its job (title, address, type); a failed lookup only leaves `job` null. */
async function joinJobs(items: MechanicEarning[]): Promise<EarningRow[]> {
    const jobs = await assistanceDAO.summaries(items.map((e) => e.assistanceRequestId)).catch(() => [] as AssistanceSummary[]);
    const byId = new Map(jobs.map((j) => [j.id, j]));
    return items.map((e) => ({ ...e, job: byId.get(e.assistanceRequestId) ?? null }));
}

/**
 * The mechanic's earnings for the given filters, joined with the title and
 * address of each job, plus the all-time totals. Reloads on focus and when the
 * filters change. `error` is set when billing could not be reached; a failed
 * job lookup only leaves `job` null ("Request details unavailable").
 * With `allTime`, also every earning regardless of the filters (`allRows`), so the totals of one role can be summed: the server's totals are
 * of the whole account. `capped` says that list hit the server's limit, so those sums may leave older ones out.
 */
export function useEarnings(filters: EarningsFilters, opts: { allTime?: boolean } = {}) {
    const allTime = !!opts.allTime;
    const [allRows, setAllRows] = useState<EarningRow[] | null>(null);
    const [capped, setCapped] = useState(false);
    const [rows, setRows] = useState<EarningRow[] | null>(null);
    const [summary, setSummary] = useState<EarningsSummary | null>(null);
    const [error, setError] = useState(false);
    const key = JSON.stringify(filters);
    // Ignores answers to filters that were replaced while loading.
    const latest = useRef(key);

    const reload = useCallback(async () => {
        latest.current = key;
        setError(false);
        try {
            const query = JSON.parse(key) as EarningsFilters;
            const res = await earningsDAO.list(query);
            const joined = await joinJobs(res.items);
            if (latest.current !== key) return;
            setSummary(res.summary);
            setRows(joined);
            if (allTime) {
                // Without a period or a status the list already is everything: one call is enough.
                const everything = !query.from && !query.to && !query.status;
                try {
                    const all = everything ? res : await earningsDAO.list({});
                    const allJoined = everything ? joined : await joinJobs(all.items);
                    if (latest.current !== key) return;
                    setAllRows(allJoined);
                    setCapped(all.items.length >= EARNINGS_PAGE_LIMIT);
                } catch {
                    if (latest.current === key) setAllRows(null);
                }
            }
        } catch {
            if (latest.current !== key) return;
            setError(true);
            setRows((prev) => prev ?? []);
        }
    }, [key, allTime]);

    useFocusEffect(
        useCallback(() => {
            reload();
        }, [reload]),
    );

    return { rows, summary, error, reload, allRows, capped };
}

/** The latest payouts (first page). Null while loading. */
export function usePayouts() {
    const [payouts, setPayouts] = useState<Payout[] | null>(null);

    const reload = useCallback(async () => {
        try {
            const page = await earningsDAO.payouts(1, 25);
            setPayouts(page.items);
        } catch {
            setPayouts((prev) => prev ?? []);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            reload();
        }, [reload]),
    );

    return { payouts, reload };
}

/**
 * The Stripe payout account's state. Read again whenever the app comes back to
 * the front, which is how the screen notices the mechanic finished onboarding
 * in the browser.
 */
export function useConnectStatus() {
    const [status, setStatus] = useState<ConnectStatus | null>(null);
    const [error, setError] = useState(false);

    const reload = useCallback(async () => {
        try {
            setStatus(await connectDAO.status());
            setError(false);
        } catch {
            setError(true);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            reload();
        }, [reload]),
    );

    useEffect(() => {
        const sub = AppState.addEventListener('change', (next) => {
            if (next === 'active') reload();
        });
        return () => sub.remove();
    }, [reload]);

    return { status, error, reload };
}
