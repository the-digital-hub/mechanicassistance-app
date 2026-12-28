import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, Briefcase, Building2, Camera, CheckCircle2, ChevronRight, Clock, FileCheck, FileText, Inbox, MapPin, Power, Radar, Route, Send, ShieldCheck } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import type { LucideIcon } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import { EmptyRequestsCard } from '@/components/ui/EmptyRequestsCard';
import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { AttentionList, AvailabilityCard, EarnNudgeStrip, SectionTitle, TodayBlock, WeeklyEarnings, type AttentionItem } from '@/components/dashboard/MechanicHomeBlocks';
import { RecentActivityList, RequestFilterChips } from '@/components/dashboard/OwnerHomeBlocks';
import { Note, SC } from '@/components/scheduled/ui';
import { TowingRequestCard } from '@/components/towing/TowingRequestCard';
import { MechanicActiveJobCard } from '@/components/ui/MechanicActiveJobCard';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { useAppointments } from '@/context/AppointmentsContext';
import { useUser } from '@/context/UserContext';
import { countCompletedToday } from '@/lib/dashboard/mechanicKpis';
import type { MechanicStatus } from '@/lib/dao/interfaces';
import { useDismissedRequests } from '@/lib/requests/dismissed';
import { setupProgress } from '@/lib/towing/setupProgress';
import type { SetupTipKey } from '@/lib/towing/setupTips';
import { MANAGE_PARAM } from '@/lib/towing/manageMode';
import { greetingKey } from '@/lib/towing/timeAgo';
import { useCollapsedSections } from '@/lib/towing/useCollapsedSections';
import { useQuoteGate } from '@/lib/towing/useQuoteGate';
import { useTowingAvailability } from '@/lib/towing/useTowingAvailability';
import { useCoverageRadius } from '@/lib/towing/coverageRadius';
import { isTowQuoteSent, towQuotesSent } from '@/lib/towing/myQuote';
import { useTowingFeed } from '@/lib/towing/useTowingFeed';
import { useTowingKpis } from '@/lib/towing/useTowingKpis';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';
import { TYPE } from '@/lib/ui/type';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';

const STATUSES: MechanicStatus[] = ['available', 'busy', 'offline'];
/** How many open requests the dashboard shows before pointing to the Requests tab. */
const PREVIEW = 6;
/** Same as the technician's feed: each card is as wide as the screen's content, the next one waits off to the side. */
const REQUEST_CARD_GAP = 24;
// Same subtle shadow as the technician's dashboard cards (MechanicHomeBlocks), so every card on a dashboard reads the same.
const CARD = {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EEF2FA',
    shadowColor: '#0E2F8A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
} as const;

const TIP_ICONS: Record<SetupTipKey, LucideIcon> = {
    identity: ShieldCheck,
    business: Building2,
    base: MapPin,
    insurance: FileText,
    insuranceFix: AlertTriangle,
    insuranceWait: Clock,
    insuranceExpiring: Clock,
    submit: Send,
};

/** The tips of "Tips for more tows": what makes a provider get (and keep) tows. Advice only, never a figure. */
const COACH: { key: 'available' | 'documents' | 'pickup' | 'photos' | 'base'; icon: LucideIcon; tint: string; color: string }[] = [
    { key: 'available', icon: Radar, tint: '#E3F6EC', color: '#15803D' },
    { key: 'documents', icon: FileCheck, tint: '#E9F1FF', color: '#1E56E3' },
    { key: 'pickup', icon: Route, tint: '#EFE9FF', color: '#6D3FD6' },
    { key: 'photos', icon: Camera, tint: '#FFF1DC', color: '#C2620A' },
    { key: 'base', icon: MapPin, tint: '#FDE8EC', color: '#D13A55' },
];

type Collapse = ReturnType<typeof useCollapsedSections>;

/** A section of the page: its title folds it, and it stays folded the next time. Defined here, not inside the screen, so folding one never rebuilds the others. */
function Section({ id, title, badge, actionLabel, onAction, collapse, children }: { id: string; title: string; badge?: number; actionLabel?: string; onAction?: () => void; collapse: Collapse; children: React.ReactNode }) {
    const folded = collapse.isCollapsed(id);
    return (
        <View className="mt-8" testID={`towing-section-${id}`}>
            <SectionTitle title={title} badge={badge} actionLabel={folded ? undefined : actionLabel} onAction={onAction} collapsed={folded} onToggle={() => collapse.toggle(id)} />
            {!folded ? children : null}
        </View>
    );
}

/**
 * The tow provider's home, laid out like the technician's: the greeting and the day at a glance, what is left of the setup, the one-tap way
 * to go online, the tows under way, the new requests, what still needs doing to quote, today's money and the week's, where they cover, a few
 * tips and the last tows. Every section folds (and stays folded, per account). It is the Dashboard tab when the account runs as a tow
 * provider, and the body of the `/towing-dashboard` route.
 */
export function TowingDashboardView() {
    const tabInset = useTabBarInset();
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const { user } = useUser();
    const { status, updating, change } = useTowingAvailability();
    const feed = useTowingFeed(true);
    const coverage = useCoverageRadius(user?.id);
    const { loading, failed, reload } = feed;
    const gate = useQuoteGate();
    const { snapshot, summary } = useTowingOnboarding();
    const dismissed = useDismissedRequests();
    const collapse = useCollapsedSections(user?.id);
    const { appointments, getActiveRequests } = useAppointments();
    // Only a pull of the finger shows the refresh spinner; the first load has its own, below.
    const [pulling, setPulling] = useState(false);
    const { width: screenWidth } = useWindowDimensions();
    const [kind, setKind] = useState<'immediate' | 'scheduled'>('immediate');
    const [page, setPage] = useState(0);
    // Each card's own height, so the pager is as tall as the card on show and not as the tallest one (the shorter ones left a gap).
    const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
    async function pull() {
        setPulling(true);
        await reload();
        setPulling(false);
    }

    // Every open request is listed; the provider's own (they can be an owner too) carry a "Your request" tag.
    // A request already quoted is not new: it counts under the quotes sent.
    const open = feed.items.filter((item) => !dismissed.ids.has(item.id) && !isTowQuoteSent(item));
    const quotesSent = towQuotesSent(feed.items).length;
    // Like the technician's feed: filter chips by kind (only when both exist) and, with several requests, a pager you swipe sideways.
    const kindOf = (item: { type?: string }): 'immediate' | 'scheduled' => (item.type === 'scheduled' ? 'scheduled' : 'immediate');
    const kinds = (['immediate', 'scheduled'] as const)
        .map((id) => ({ id, label: t(`dashboard.mechanic.tabs.${id}`), count: open.filter((item) => kindOf(item) === id).length }))
        .filter((k) => k.count > 0);
    const activeKind = kinds.some((k) => k.id === kind) ? kind : kinds[0]?.id ?? kind;
    const ofKind = open.filter((item) => kindOf(item) === activeKind);
    const shownRequests = ofKind.slice(0, PREVIEW);
    const requestCardWidth = screenWidth - 40;
    const pageIdx = Math.min(page, Math.max(0, shownRequests.length - 1));
    // Accepted onward: a request still being bid on is not a tow yet. In the tow mode the list holds tow jobs only.
    const underway = getActiveRequests().filter((a) => a.status !== 'pending' && a.status !== 'offered');
    const completed = appointments.filter((a) => a.status === 'completed').sort((a, b) => (b.completedAt || b.updatedAt || '').localeCompare(a.completedAt || a.updatedAt || ''));
    const towIds = useMemo(() => new Set(appointments.map((a) => a.id)), [appointments]);
    const kpis = useTowingKpis(true, towIds, completed.length);
    const progress = setupProgress(snapshot, summary);
    const base = snapshot?.branches?.[0] ?? null;
    const firstName = user?.name ? user.name.split(' ')[0] : '';
    // The welcome names the business too: it is the company that is ready to tow, not only the person.
    const company = snapshot?.organization?.name?.trim() || '';
    const money = (n: number) => new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'USD' }).format(n);

    async function pick(next: MechanicStatus) {
        if (next === status) return;
        const failure = await change(next);
        if (failure) {
            const key = failure === 'role' ? 'errorRole' : failure === 'suspended' ? 'errorSuspended' : 'errorFailed';
            appAlert(t('towingDashboard.availability.errorTitle'), t(`towingDashboard.availability.${key}`));
        }
    }

    const attention: AttentionItem[] = gate.tips.map((tip) => ({
        id: tip.key,
        tone: tip.kind === 'todo' ? 'amber' : 'blue',
        icon: TIP_ICONS[tip.key],
        title: t(`towingDashboard.tips.${tip.key}.title`),
        sub: t(`towingDashboard.tips.${tip.key}.sub`),
        cta: t(`towingDashboard.tips.${tip.key}.cta`),
        onPress: () => gate.goTo(tip),
    }));

    const pills = [
        underway.length > 0 ? { key: 'tows', Icon: Briefcase, text: t('towingDashboard.summaryTows', { count: underway.length }) } : null,
        open.length > 0 ? { key: 'requests', Icon: Inbox, text: t('towingDashboard.summaryRequests', { count: open.length }) } : null,
        quotesSent > 0 ? { key: 'quotes', Icon: Send, text: t('towingDashboard.summaryQuotes', { count: quotesSent }) } : null,
    ].filter((x): x is { key: string; Icon: LucideIcon; text: string } => !!x);
    if (pills.length === 0 && attention.length === 0) pills.push({ key: 'clear', Icon: CheckCircle2, text: t('dashboard.mechanic.summaryEmpty') });

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-dashboard">
            <ScrollView
                contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 + tabInset }}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} />}
            >
                <View style={{ marginTop: 18 }}>
                    <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t(greetingKey())}</Text>
                    </View>
                </View>

                <Text className={`text-gray-900 font-outfit-bold ${company ? 'mb-1.5' : 'mb-3'}`} style={TYPE.screenTitle}>
                    {t('towingDashboard.readyToTow')}{firstName ? `, ${firstName}` : ''}
                </Text>
                {company ? (
                    <View className={`flex-row items-center ${pills.length > 0 ? 'mb-4' : ''}`} style={{ gap: 8 }} testID="towing-dashboard-company">
                        <Building2 size={18} color="#1E56E3" />
                        <Text className="font-outfit-semibold flex-1" numberOfLines={1} style={{ fontSize: 17, lineHeight: 24, color: '#4A5470' }}>{company}</Text>
                    </View>
                ) : null}

                {/* No pills, no row: an empty one still held its margin and pushed the first section away from the greeting. */}
                {pills.length > 0 ? (
                <View className="flex-row flex-wrap mb-2" style={{ gap: 8 }} testID="towing-dashboard-summary">
                    {pills.map(({ key, Icon, text }) => (
                        <View key={key} className="flex-row items-center" style={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EAF5' }}>
                            <Icon size={16} color={key === 'clear' ? '#10B981' : '#1E56E3'} />
                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#0B1530' }}>{text}</Text>
                        </View>
                    ))}
                </View>
                ) : null}

                {/* What is left of the setup, as a bar of steps: the first thing to see until it is all done. */}
                {progress && !progress.complete ? (
                    <View className="mb-6 p-4" style={CARD} testID="towing-dashboard-progress">
                        <View className="flex-row items-center justify-between">
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: SC.text }}>{t('towingDashboard.progress.title')}</Text>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: SC.muted }}>{t('towingDashboard.progress.steps', { done: progress.done, total: progress.total })}</Text>
                        </View>
                        <View className="flex-row" style={{ gap: 6, marginTop: 12 }}>
                            {Array.from({ length: progress.total }, (_, i) => (
                                <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < progress.done ? '#1E56E3' : '#E4EAF5' }} />
                            ))}
                        </View>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 10 }}>{t('towingDashboard.progress.sub')}</Text>
                        <TouchableOpacity onPress={() => router.push('/towing-onboarding' as never)} activeOpacity={0.8} accessibilityRole="button" style={{ marginTop: 14 }} testID="towing-dashboard-progress-cta">
                            <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                                <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('towingDashboard.progress.cta')}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* Not available: no new tow requests reach the provider, so offer the one tap that fixes it. */}
                {status !== 'available' ? (
                    <View className="mb-6 p-4 rounded-2xl" style={{ backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', gap: 10 }} testID="towing-dashboard-go-online">
                        <View className="flex-row items-start" style={{ gap: 12 }}>
                            <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFEDD5' }}>
                                <Power size={20} color="#EA580C" />
                            </View>
                            <View className="flex-1" style={{ minWidth: 0 }}>
                                <Text className="font-outfit-semibold text-[15px]" style={{ color: '#7C2D12' }}>
                                    {status === 'busy' ? t('towingDashboard.goOnline.busyTitle') : t('towingDashboard.goOnline.offlineTitle')}
                                </Text>
                                <Text className="font-outfit-regular mt-0.5" style={{ ...TYPE.helper, color: '#9A3412' }}>{t('towingDashboard.goOnline.message')}</Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            onPress={() => void pick('available')}
                            disabled={updating}
                            activeOpacity={0.85}
                            className="items-center justify-center self-start"
                            style={{ minHeight: 40, minWidth: 40, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#1E56E3', marginLeft: 52, opacity: updating ? 0.6 : 1 }}
                            accessibilityRole="button"
                            testID="towing-dashboard-go-online-button"
                        >
                            {updating ? <ActivityIndicator color="#FFFFFF" /> : <Text className="font-outfit-bold text-white" style={{ fontSize: 14, lineHeight: 20 }}>{t('towingDashboard.goOnline.action')}</Text>}
                        </TouchableOpacity>
                    </View>
                ) : null}

                {status !== 'available' ? (
                    <View className="mb-2" testID="towing-dashboard-availability">
                        <AvailabilityCard
                            title={t('towingDashboard.availabilityTitle')}
                            liveLabel={t(`towingDashboard.availability.${status}`).toUpperCase()}
                            status={status}
                            options={STATUSES.map((s) => ({ id: s, label: t(`towingDashboard.availability.${s}`) }))}
                            description={t('towingDashboard.availability.hint')}
                            disabled={updating}
                            onChange={(next) => void pick(next)}
                        />
                    </View>
                ) : null}

                {underway.length > 0 ? (
                    <View testID="towing-dashboard-underway">
                        <Section collapse={collapse} id="active" title={t('dashboard.mechanic.activeJob.title', { count: underway.length })} badge={underway.length}>
                            <View style={{ gap: 14 }}>
                                {underway.map((job) => <MechanicActiveJobCard key={job.id} appointment={job} />)}
                            </View>
                        </Section>
                    </View>
                ) : null}

                <View testID="towing-dashboard-requests">
                    <Section
                        collapse={collapse}
                        id="requests"
                        title={t('towingDashboard.requests.newTitle')}
                        badge={open.length}
                        actionLabel={ofKind.length > PREVIEW ? t('towingDashboard.requests.seeAll') : undefined}
                        onAction={() => router.push('/(tabs)/assist' as never)}
                    >
                        {open.length > 0 ? (
                            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490', marginBottom: 12 }}>
                                {kinds.length > 1 ? t('dashboard.mechanic.typeCaption') : t('towingDashboard.requests.waitingCaption', { count: open.length })}
                            </Text>
                        ) : null}
                        {kinds.length > 1 ? <RequestFilterChips chips={kinds} selected={activeKind} onSelect={(id) => { setKind(id); setPage(0); }} /> : null}
                        {failed ? (
                            <Note tone="amber" onPress={() => void reload()} testID="towing-dashboard-load-failed">
                                {t('towingDashboard.requests.loadFailed')} {t('towingDashboard.requests.retry')}
                            </Note>
                        ) : loading && open.length === 0 ? (
                            <SkeletonCards count={1} />
                        ) : open.length === 0 ? (
                            <EmptyRequestsCard
                                testID="towing-dashboard-empty"
                                title={t('towingDashboard.requests.empty')}
                                body={t(status === 'available' ? 'towingDashboard.requests.emptySub' : 'towingDashboard.requests.emptyOffline')}
                                listeningLabel={status === 'available' ? t('dashboard.mechanic.emptyFeedListening') : null}
                            />
                        ) : (
                            (() => {
                                const card = (item: (typeof shownRequests)[number]) => <TowingRequestCard key={item.id} item={item} own={!!item.userId && item.userId === user?.id} onOpen={() => gate.openRequest(item)} onDismiss={() => dismissed.dismiss(item.id)} />;
                                if (shownRequests.length < 2) return <View>{shownRequests.map(card)}</View>;
                                return (
                                    <View testID="towing-dashboard-pager">
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            decelerationRate="fast"
                                            snapToInterval={requestCardWidth + REQUEST_CARD_GAP}
                                            snapToAlignment="start"
                                            style={{ marginHorizontal: -20, ...(cardHeights[shownRequests[pageIdx]?.id] ? { height: cardHeights[shownRequests[pageIdx].id] + 14 } : {}) }}
                                            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 14, gap: REQUEST_CARD_GAP, alignItems: 'flex-start' }}
                                            onMomentumScrollEnd={(e) => setPage(Math.max(0, Math.min(shownRequests.length - 1, Math.round(e.nativeEvent.contentOffset.x / (requestCardWidth + REQUEST_CARD_GAP)))))}
                                        >
                                            {shownRequests.map((item) => <View key={item.id} style={{ width: requestCardWidth }} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setCardHeights((m) => (m[item.id] === h ? m : { ...m, [item.id]: h })); }}>{card(item)}</View>)}
                                        </ScrollView>
                                        {/* Same-size dots centered under the cards, like any pager. */}
                                        <View className="flex-row items-center justify-center" style={{ gap: 8, marginTop: 2 }} accessibilityLabel={`${pageIdx + 1} / ${shownRequests.length}`} testID="towing-dashboard-pager-dots">
                                            {shownRequests.map((item, i) => <View key={item.id} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === pageIdx ? '#1E56E3' : '#CBD8F5' }} />)}
                                        </View>
                                    </View>
                                );
                            })()
                        )}
                    </Section>
                </View>

                {attention.length > 0 ? (
                    <View testID="towing-dashboard-tips">
                        <Section collapse={collapse} id="attention" title={t('dashboard.mechanic.attention.title')}>
                            <AttentionList items={attention} />
                        </Section>
                    </View>
                ) : null}

                <View className="mt-6">
                    <EarnNudgeStrip
                        nudge={
                            status !== 'available'
                                ? { label: t('towingDashboard.nudge.offlineLabel'), text: t('towingDashboard.nudge.goAvailable'), cta: t('towingDashboard.nudge.goAvailableCta'), onPress: () => void pick('available') }
                                : { live: true, label: t('towingDashboard.nudge.liveLabel'), text: open.length > 0 ? t('towingDashboard.nudge.requests', { count: open.length }) : t('towingDashboard.nudge.lookout') }
                        }
                    />
                </View>

                {/* Today: what was earned from tows and how many were finished; the technician's own block, with the tow figures. */}
                <View testID="towing-dashboard-today">
                    <Section collapse={collapse} id="today" title={t('dashboard.mechanic.todayTitle')} actionLabel={t('dashboard.mechanic.viewEarnings')} onAction={() => router.push('/payments' as never)}>
                        <TodayBlock
                            earnedLabel={t('dashboard.mechanic.earnedToday')}
                            earned={kpis.earnedToday === null ? null : money(kpis.earnedToday)}
                            jobsLabel={t('dashboard.mechanic.jobsToday')}
                            jobs={countCompletedToday(appointments).toString()}
                            ratingLabel=""
                            rating="—"
                            second={{ icon: <TowTruckIcon size={18} color="#1E56E3" />, accent: '#1E56E3', label: t('towingDashboard.stats.done'), value: String(completed.length) }}
                        />
                    </Section>
                </View>

                {kpis.week && kpis.week.total > 0 ? (
                    <View testID="towing-dashboard-week">
                        <Section collapse={collapse} id="week" title={t('dashboard.mechanic.weekTitle')} actionLabel={t('dashboard.mechanic.payouts')} onAction={() => router.push('/payments' as never)}>
                            <WeeklyEarnings
                                label={t('dashboard.mechanic.thisWeek')}
                                total={money(kpis.week.total)}
                                days={kpis.week.days}
                                todayIdx={kpis.week.todayIdx}
                                dayLabels={t('dashboard.mechanic.dayLetters', { returnObjects: true }) as unknown as string[]}
                            />
                        </Section>
                    </View>
                ) : null}

                {/* Where the provider covers: the base they work from and how far the requests reach. */}
                <View testID="towing-dashboard-coverage">
                    <Section collapse={collapse} id="coverage" title={t('towingDashboard.coverage.title')}>
                        <View style={CARD}>
                            {base ? (
                                <>
                                    <CardRow icon={MapPin} label={t('towingDashboard.coverage.base')}>
                                        <Text className="font-outfit-bold text-base text-gray-900">{base.name}</Text>
                                        {base.address ? <Text className="font-outfit-regular text-[#6B7490] mt-0.5" style={TYPE.helper}>{base.address}</Text> : null}
                                    </CardRow>
                                    <CardRow icon={Radar} label={t('towingDashboard.coverage.reach')} last>
                                        <Text className="font-outfit-bold text-base text-gray-900">{t('towingDashboard.coverage.radius', { miles: coverage.miles })}</Text>
                                    </CardRow>
                                </>
                            ) : (
                                <View className="p-5">
                                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted }}>{t('towingDashboard.coverage.noBase')}</Text>
                                </View>
                            )}
                            <View className="px-5 pb-4" style={{ paddingTop: base ? 4 : 0 }}>
                                <TouchableOpacity
                                    onPress={() => router.push(`/towing-onboarding/base?${MANAGE_PARAM}` as never)}
                                    activeOpacity={0.8}
                                    accessibilityRole="button"
                                    className="rounded-[14px] items-center justify-center"
                                    style={{ minHeight: 46, backgroundColor: '#E6EAF2' }}
                                    testID="towing-dashboard-coverage-edit"
                                >
                                    <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: '#4A5470' }}>{t(base ? 'towingDashboard.coverage.edit' : 'towingDashboard.coverage.add')}</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </Section>
                </View>

                {/* A few tips, as a list: what a provider does to get tows and keep them. */}
                <View testID="towing-dashboard-coach">
                    <Section collapse={collapse} id="coach" title={t('towingDashboard.coach.title')}>
                        <View style={CARD}>
                            {COACH.map(({ key, icon: Icon, tint, color }, i) => (
                                <View
                                    key={key}
                                    className={`flex-row items-start px-5 py-4 ${i === COACH.length - 1 ? '' : 'border-b border-gray-100'}`}
                                    style={{ gap: 14 }}
                                    testID={`towing-coach-${key}`}
                                >
                                    <View className="w-11 h-11 rounded-xl justify-center items-center" style={{ backgroundColor: tint }}>
                                        <Icon size={22} color={color} />
                                    </View>
                                    <View className="flex-1" style={{ minWidth: 0 }}>
                                        <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: SC.text }}>{t(`towingDashboard.coach.${key}.title`)}</Text>
                                        <Text className="font-outfit-regular" style={{ fontSize: 15, lineHeight: 22, color: '#4A5470', marginTop: 4 }}>{t(`towingDashboard.coach.${key}.body`)}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    </Section>
                </View>

                {completed.length > 0 ? (
                    <View testID="towing-dashboard-recent">
                        <Section
                            collapse={collapse}
                            id="recent"
                            title={t('towingDashboard.recent.title')}
                            actionLabel={t('towingDashboard.recent.seeAll')}
                            onAction={() => router.push({ pathname: '/(tabs)/appointments', params: { tab: 'past' } } as never)}
                        >
                            <RecentActivityList
                                items={completed.slice(0, 3).map((a) => ({
                                    id: a.id,
                                    title: a.title || t('towingDashboard.requests.kind'),
                                    sub: a.car || '',
                                    date: formatLocalDateTime(a.completedAt || a.date, i18n.language) || undefined,
                                    kicker: t('towingDashboard.requests.kind'),
                                    icon: TowTruckIcon,
                                    onPress: () => router.push({ pathname: '/(tabs)/appointments/[id]', params: { id: a.id } }),
                                }))}
                            />
                        </Section>
                    </View>
                ) : null}

                <View className="mt-8 mb-4">
                    <TouchableOpacity
                        onPress={() => router.push('/towing-onboarding' as never)}
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        className="flex-row items-center"
                        style={{ gap: 12, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#E4EAF5' }}
                        testID="towing-dashboard-setup"
                    >
                        <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                            <ShieldCheck size={20} color="#1E56E3" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: SC.text }}>{t(`towingOnboarding.stage.${gate.summary.stage}`)}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted }}>{t('towingDashboard.viewSetup')}</Text>
                        </View>
                        <ChevronRight size={20} color={SC.muted} />
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </View>
    );
}
