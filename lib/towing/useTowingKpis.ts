import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { localDayBounds, localWeekBounds, sumNetEarnings, weekDailyTotals } from '@/lib/dashboard/mechanicKpis';
import { earningsDAO } from '@/lib/dao/EarningsDAO';
import type { MechanicEarning } from '@/lib/dao/interfaces';
import { towEarnings } from './towKpis';

/**
 * What the tow dashboard shows of the money: net earned today and per day of the week, from the earnings of the tow requests only. Each is
 * null while loading or when the service could not be reached, never a made-up number; a failed reload keeps the last good one.
 */
export function useTowingKpis(enabled: boolean, towIds: ReadonlySet<string>, refreshKey: unknown) {
    const [dayItems, setDayItems] = useState<MechanicEarning[] | null>(null);
    const [weekItems, setWeekItems] = useState<MechanicEarning[] | null>(null);

    const reload = useCallback(() => {
        if (!enabled) return;
        earningsDAO.list(localDayBounds()).then((res) => setDayItems(res.items)).catch(() => undefined);
        earningsDAO.list(localWeekBounds()).then((res) => setWeekItems(res.items)).catch(() => undefined);
    }, [enabled]);

    useFocusEffect(reload);
    useEffect(() => { reload(); }, [reload, refreshKey]);

    const earnedToday = useMemo(() => (dayItems === null ? null : sumNetEarnings(towEarnings(dayItems, towIds))), [dayItems, towIds]);
    const week = useMemo(() => (weekItems === null ? null : weekDailyTotals(towEarnings(weekItems, towIds))), [weekItems, towIds]);
    return { earnedToday, week };
}
