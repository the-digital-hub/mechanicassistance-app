import { useFocusEffect, useRouter } from 'expo-router';
import { Bell, BriefcaseBusiness, Check, Clock, MapPin, SearchX, Send, WifiOff, X, type LucideIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { JobCard, JC } from '@/components/jobs/JobCard';
import { EmptyStateIcon } from '@/components/ui/EmptyStateIcon';
import { JobDisclaimer } from '@/components/jobs/JobDisclaimer';
import { JobFilterSheet } from '@/components/jobs/JobFilterSheet';
import { JobResultsBar } from '@/components/jobs/JobResultsBar';
import { JobsSearchRow } from '@/components/jobs/JobsSearchRow';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { JOBS_ENABLED, NO_JOB_FILTERS, countJobFilters, filterOpenings, specialtiesOf, type JobFilters } from '@/lib/jobs';
import { alertsAsked, markAlertsAsked, useDismissedJobs, useJobAlerts, useJobOpenings } from '@/lib/jobs/hooks';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { TYPE } from '@/lib/ui/type';

/** A green pill with a dot that breathes: the board is open and listening. */
function LiveBadge({ label }: { label: string }) {
    const pulse = useRef(new Animated.Value(0.35)).current;
    useEffect(() => {
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return (
        <View testID="jobs-live-badge" className="flex-row items-center rounded-full" style={{ gap: 8, marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: JC.greenSoft }}>
            <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#12A150', opacity: pulse }} />
            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: JC.green }}>{label}</Text>
        </View>
    );
}

/** What the board is for, as three short lines with a soft icon tile each: shown while there is nothing to list yet. */
function BoardPerks() {
    const { t } = useTranslation();
    const rows: { icon: LucideIcon; text: string }[] = [
        { icon: Clock, text: t('jobs.emptyPerks.pay') },
        { icon: MapPin, text: t('jobs.emptyPerks.near') },
        { icon: Send, text: t('jobs.emptyPerks.apply') },
    ];
    return (
        <View testID="jobs-perks" style={{ alignSelf: 'stretch', marginTop: 14, padding: 14, gap: 12, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: JC.border }}>
            {rows.map(({ icon: Icon, text }) => (
                <View key={text} className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: JC.soft }}>
                        <Icon size={20} color={JC.blue} />
                    </View>
                    <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.text, flex: 1 }}>{text}</Text>
                </View>
            ))}
        </View>
    );
}

/** What the board shows when there is nothing to list: the animated icon, a title, one line of help and, if there is one, the action. */
function BoardEmpty({ icon, title, hint, badge, testID, children }: { icon: LucideIcon; title: string; hint?: string; badge?: string; testID: string; children?: React.ReactNode }) {
    return (
        <View testID={testID} className="items-center" style={{ gap: 10, paddingTop: 28, paddingBottom: 8, paddingHorizontal: 12 }}>
            <EmptyStateIcon icon={icon} loop />
            {badge ? <LiveBadge label={badge} /> : null}
            <Text className="font-outfit-bold text-center" style={{ fontSize: 20, lineHeight: 26, color: JC.text, marginTop: 10 }}>{title}</Text>
            {hint ? <Text className="font-outfit-regular text-center" style={{ ...TYPE.helper, color: JC.muted, maxWidth: 300 }}>{hint}</Text> : null}
            {children}
        </View>
    );
}

/** The technician's job board: openings that shops and dealerships post to work by the hour or by the day. */
export default function JobsScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const tabInset = useTabBarInset();
    const { items, loading, failed, noBaseLocation, reload, markSeen } = useJobOpenings(JOBS_ENABLED);
    const alerts = useJobAlerts(JOBS_ENABLED);
    const [asked, setAsked] = useState(true);
    // What the person just answered: "on" says so for a moment (and is where the switch in Settings can be found).
    const [answered, setAnswered] = useState<'on' | 'later' | null>(null);
    const [query, setQuery] = useState('');
    const [filters, setFilters] = useState<JobFilters>(NO_JOB_FILTERS);
    const [sheet, setSheet] = useState(false);

    // Read again every time the board comes into view: turning the alerts off in Settings makes it ask again.
    useFocusEffect(useCallback(() => { void alertsAsked().then(setAsked); }, []));
    // What is on screen is seen: the profile's "New" goes away.
    useEffect(() => { if (!loading && !failed) markSeen(); }, [loading, failed, markSeen]);

    useEffect(() => {
        if (answered !== 'on') return;
        const id = setTimeout(() => setAnswered(null), 3000);
        return () => clearTimeout(id);
    }, [answered]);

    const answer = (turnOn: boolean) => {
        markAlertsAsked();
        setAsked(true);
        setAnswered(turnOn ? 'on' : 'later');
        if (turnOn) void alerts.set(true);
    };
    const showPrompt = !asked && alerts.on === false;
    const { dismissed, dismiss, restore } = useDismissedJobs();
    // The ones crossed out stay out of the list; the "Dismissed" filter shows only those, so they can be brought back.
    const available = useMemo(() => items.filter((o) => dismissed.includes(o.id) === (filters.dismissed === 'yes')), [items, dismissed, filters.dismissed]);
    const shown = useMemo(() => filterOpenings(available, query, filters), [available, query, filters]);
    const specialties = useMemo(() => specialtiesOf(items), [items]);
    const filtering = countJobFilters(filters) > 0 || query.trim().length > 0;

    return (
        <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingBottom: 40 + tabInset, gap: 14 }}>
                <ScreenHeading badge={t('jobs.badge')} title={t('jobs.title')} subtitle={t('jobs.subtitle')} />

                {/* One quiet line: the alerts are offered once, and "×" is "not now". */}
                {answered === 'on' ? (
                    <View testID="jobs-alerts-done" className="flex-row items-center" style={{ gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, backgroundColor: JC.greenSoft }}>
                        <Check size={18} color={JC.green} strokeWidth={3} />
                        <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.green, flex: 1 }}>{t('jobs.alertsPrompt.done')}</Text>
                    </View>
                ) : showPrompt ? (
                    <View testID="jobs-alerts-prompt" className="flex-row items-center" style={{ gap: 6, minHeight: 56, paddingLeft: 14, paddingRight: 4, borderRadius: 14, backgroundColor: JC.soft }}>
                        <Bell size={18} color={JC.blue} />
                        <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.text, flex: 1, marginLeft: 4 }}>{t('jobs.alertsPrompt.title')}</Text>
                        <Pressable onPress={() => answer(true)} accessibilityRole="button" testID="jobs-alerts-on" hitSlop={6} style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 16, borderRadius: 100, backgroundColor: pressed ? '#D7E4FF' : '#FFFFFF', justifyContent: 'center' })}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: JC.blue }}>{t('jobs.alertsPrompt.on')}</Text>
                        </Pressable>
                        <Pressable onPress={() => answer(false)} accessibilityRole="button" accessibilityLabel={t('jobs.alertsPrompt.later')} testID="jobs-alerts-later" hitSlop={8} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#D7E4FF' : 'transparent' })}>
                            <X size={18} color={JC.muted} />
                        </Pressable>
                    </View>
                ) : null}

                {!loading && !failed && items.length > 0 ? (
                    <JobsSearchRow value={query} onChange={setQuery} active={countJobFilters(filters)} onOpenFilters={() => setSheet(true)} />
                ) : null}

                {loading ? (
                    <ActivityIndicator style={{ marginTop: 24 }} color={JC.blue} />
                ) : noBaseLocation ? (
                    <BoardEmpty testID="jobs-no-base" icon={MapPin} title={t('jobs.noBaseTitle')} hint={t('jobs.noBaseLocation')} />
                ) : failed ? (
                    <BoardEmpty testID="jobs-failed" icon={WifiOff} title={t('jobs.failed')}>
                        <TouchableOpacity onPress={reload} activeOpacity={0.85} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#4A5470' }}>{t('jobs.retry')}</Text>
                        </TouchableOpacity>
                    </BoardEmpty>
                ) : items.length === 0 ? (
                    <BoardEmpty testID="jobs-empty" icon={BriefcaseBusiness} title={t('jobs.empty')} hint={t('jobs.emptyHint')} badge={t('jobs.emptyListening')}>
                        <BoardPerks />
                    </BoardEmpty>
                ) : shown.length === 0 ? (
                    // Nothing left because every opening was dismissed (no search, no filter on): say so and offer the way back.
                    !filtering && dismissed.length > 0 ? (
                        <BoardEmpty testID="jobs-all-dismissed" icon={SearchX} title={t('jobs.allDismissed')} hint={t('jobs.allDismissedHint')}>
                            <TouchableOpacity onPress={() => setFilters({ ...NO_JOB_FILTERS, dismissed: 'yes' })} activeOpacity={0.85} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#4A5470' }}>{t('jobs.seeDismissed')}</Text>
                            </TouchableOpacity>
                        </BoardEmpty>
                    ) : (
                    <BoardEmpty testID="jobs-none" icon={SearchX} title={filters.dismissed === 'yes' && !query.trim() ? t('jobs.noneDismissed') : t('jobs.noMatch')}>
                        <TouchableOpacity onPress={() => { setQuery(''); setFilters(NO_JOB_FILTERS); }} activeOpacity={0.85} style={{ minHeight: 48, paddingHorizontal: 24, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#4A5470' }}>{t('jobs.filters.clear')}</Text>
                        </TouchableOpacity>
                    </BoardEmpty>
                    )
                ) : (
                    <>
                        <JobResultsBar count={shown.length} filtering={filtering} filters={filters} onChange={setFilters} />
                        {shown.map((job) => (
                            <JobCard key={job.id} job={job} dismissed={filters.dismissed === 'yes'} onDismiss={() => (filters.dismissed === 'yes' ? restore(job.id) : dismiss(job.id))}
                                onPress={() => router.push({ pathname: '/job-detail' as never, params: { id: job.id } })} />
                        ))}
                    </>
                )}

                <JobDisclaimer />
            </ScrollView>

            <JobFilterSheet visible={sheet} filters={filters} specialties={specialties} onClose={() => setSheet(false)} onApply={(f) => { setFilters(f); setSheet(false); }} />
        </View>
    );
}
