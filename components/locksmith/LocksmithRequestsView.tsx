import { useLocalSearchParams, useRouter } from 'expo-router';
import { BellOff, Radar } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { RequestTypeTabs } from '@/components/dashboard/MechanicHomeBlocks';
import { ShowHiddenPill } from '@/components/dashboard/RequestDismiss';
import { UndoToast } from '@/components/dashboard/UndoToast';
import { LocksmithQuoteCard } from '@/components/locksmith/LocksmithQuoteCard';
import { LocksmithRequestCard } from '@/components/locksmith/LocksmithRequestCard';
import { ListeningChip } from '@/components/towing/ListeningChip';
import { RequestsFilterSheet } from '@/components/scheduled/RequestsFilterSheet';
import { FilterChip, SearchRow } from '@/components/scheduled/RequestsSearchRow';
import { Note, SC } from '@/components/scheduled/ui';
import { EmptyStateIcon } from '@/components/ui/EmptyStateIcon';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { useUser } from '@/context/UserContext';
import { useScrollPressGuard } from '@/hooks/useScrollPressGuard';
import { locksmithDetailsOf } from '@/lib/locksmith/request';
import { useLocksmithAvailability } from '@/lib/locksmith/useLocksmithAvailability';
import { useLocksmithFeed } from '@/lib/locksmith/useLocksmithFeed';
import { useLocksmithQuoteGate } from '@/lib/locksmith/useLocksmithQuoteGate';
import { ProviderVerticalProvider } from '@/lib/providers/vertical';
import { useDismissedRequests } from '@/lib/requests/dismissed';
import { isTowQuoteSent, towQuotesSent } from '@/lib/towing/myQuote';
import { TYPE } from '@/lib/ui/type';

const SORTS = ['newest', 'closest'] as const;
type Sort = (typeof SORTS)[number];

/** The miles of a "3.2 mi" distance as a number; a request without one goes last when sorting by distance. */
function miles(distance?: string): number {
    const n = parseFloat(String(distance ?? ''));
    return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

/**
 * The Requests tab of a locksmith provider, laid out like the tow provider's and the technician's: the badge, title and subtitle, a search with
 * its sort, and the open locksmith requests as the same cards (with the X to hide one and "Show hidden" to bring them back). The first read
 * shows the shape of the screen with placeholders; pulling down reads it again. The provider can always look at the requests; what keeps them
 * from answering one (a step of the setup still theirs to do) is said when they tap it, and as a note on top. A request they already quoted
 * leaves the new ones and waits under "Your quotes", the other half of the tab (the Appointments summary lands on it).
 */
export function LocksmithRequestsView() {
    // The setup the gate reads is the locksmith's: it is read inside the locksmith provider.
    return (
        <ProviderVerticalProvider vertical="locksmith">
            <Requests />
        </ProviderVerticalProvider>
    );
}

function Requests() {
    const tabInset = useTabBarInset();
    const { t } = useTranslation();
    const { user } = useUser();
    const router = useRouter();
    const { filter: filterParam } = useLocalSearchParams<{ filter?: string }>();
    const [chosen, setChosen] = useState<'new' | 'quotes'>(filterParam === 'quotes' ? 'quotes' : 'new');
    const { scrollProps, guard } = useScrollPressGuard();
    const feed = useLocksmithFeed(true);
    const { loading, failed, reload } = feed;
    const gate = useLocksmithQuoteGate();
    const { status, updating, change } = useLocksmithAvailability();
    const dismissed = useDismissedRequests();
    const [hideUndo, setHideUndo] = useState<{ id: string; reqId: string } | null>(null);
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<Sort>('newest');
    const [sheet, setSheet] = useState(false);
    const [pulling, setPulling] = useState(false);
    // Only its first load holds the screen back: a later (failed) reload must not bring the placeholders back.
    const loaded = useRef(false);
    if (!loading) loaded.current = true;

    async function pull() {
        setPulling(true);
        await reload();
        setPulling(false);
    }

    // Every open request is listed; the provider's own (they can be an owner too) carry a "Your request" tag.
    // A request this provider already quoted is not new any more: it is under "Your quotes".
    const sentQuotes = useMemo(() => towQuotesSent(feed.items), [feed.items]);
    const section = chosen === 'quotes' && sentQuotes.length > 0 ? 'quotes' : 'new';
    const candidates = useMemo(() => feed.items.filter((item) => !isTowQuoteSent(item)), [feed.items]);
    const visible = useMemo(() => candidates.filter((item) => !dismissed.ids.has(item.id)), [candidates, dismissed.ids]);
    const hidden = candidates.length - visible.length;
    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const found = q
            ? visible.filter((r) => [r.car, r.address, r.notes, r.title, r.refCode, r.zip, locksmithDetailsOf(r)?.situation].some((v) => String(v ?? '').toLowerCase().includes(q)))
            : visible;
        return sort === 'closest' ? [...found].sort((a, b) => miles(a.distance) - miles(b.distance)) : found;
    }, [visible, query, sort]);

    function hide(id: string) {
        dismissed.dismiss(id);
        setHideUndo({ id: `${id}:${Date.now()}`, reqId: id });
    }

    if (!loaded.current && loading) {
        // The shape of the screen, not a spinner: the heading is already there and the cards are placeholders.
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }} testID="locksmith-requests">
                <ScrollView scrollEnabled={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingBottom: 40 + tabInset }}>
                    <Heading />
                    <SkeletonCards count={3} />
                </ScrollView>
            </View>
        );
    }

    const blockers = gate.todo;
    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="locksmith-requests">
            <ScrollView
                {...scrollProps}
                contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingBottom: 40 + tabInset }}
                refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} />}
            >
                <Heading quotes={section === 'quotes'} />

                {/* New requests | Your quotes: two halves of the width, only once there is a quote. */}
                {sentQuotes.length > 0 ? (
                    <View className="mb-6">
                        <RequestTypeTabs
                            tabs={[
                                { id: 'new', label: t('assist.newRequests'), count: visible.length },
                                { id: 'quotes', label: t('assist.yourQuotes'), count: sentQuotes.length },
                            ]}
                            selected={section}
                            onSelect={(id) => setChosen(id === 'quotes' ? 'quotes' : 'new')}
                            slots={2}
                        />
                    </View>
                ) : null}

                {/* Not available: the list still shows what nobody has taken, but no new request reaches them. */}
                {status !== 'available' ? (
                    <View className="rounded-2xl p-4 mb-4 flex-row items-start" style={{ backgroundColor: '#F4F8FF', borderWidth: 1, borderColor: '#E1EAFB' }} testID="locksmith-requests-status-banner">
                        <BellOff size={20} color="#0047AB" style={{ marginTop: 2 }} />
                        <View className="flex-1 ml-3">
                            <Text className="text-gray-900 font-outfit-semibold text-sm">{t(status === 'busy' ? 'locksmithDashboard.goOnline.busyTitle' : 'locksmithDashboard.goOnline.offlineTitle')}</Text>
                            <Text className="text-gray-600 font-outfit-regular text-sm mt-1">{t('locksmithDashboard.goOnline.message')}</Text>
                            <TouchableOpacity
                                onPress={() => { void change('available'); }}
                                disabled={updating}
                                className="mt-3 self-start px-3 py-2 rounded-lg"
                                style={{ backgroundColor: '#0047AB', opacity: updating ? 0.6 : 1 }}
                                accessibilityRole="button"
                                testID="locksmith-requests-go-available"
                            >
                                {updating ? <ActivityIndicator size="small" color="#fff" /> : <Text className="text-white font-outfit-bold text-sm">{t('locksmithDashboard.nudge.goAvailableCta')}</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : null}

                {/* What keeps them from quoting is something to fix right here: the note takes them to the first thing missing. */}
                {blockers.length > 0 ? (
                    <View className="mb-6">
                        <Note tone="amber" title={t('towingDashboard.requests.blockedTitle')} onPress={() => gate.goTo(blockers[0])} testID="locksmith-requests-blocked-note">
                            {t(`towingDashboard.tips.${blockers[0].key}.title`)}
                        </Note>
                    </View>
                ) : null}

                {failed ? (
                    <View className="mb-4">
                        <Note tone="amber" onPress={() => void reload()} testID="locksmith-requests-load-failed">
                            {t('locksmithDashboard.list.loadFailed')} {t('locksmithDashboard.list.retry')}
                        </Note>
                    </View>
                ) : null}

                {section === 'quotes' ? (
                    <View className="gap-4" testID="locksmith-requests-quotes">
                        {sentQuotes.map((item) => (
                            <LocksmithQuoteCard key={item.id} item={item} onOpen={guard(() => router.push({ pathname: `/assist/${item.id}` as never, params: { requestId: item.id, assistanceType: 'locksmith' } }))} />
                        ))}
                    </View>
                ) : null}

                {/* The ones hidden with the X: one pill brings them all back. */}
                {section === 'new' && hidden > 0 ? (
                    <View className="flex-row justify-end mb-3">
                        <ShowHiddenPill count={hidden} onPress={dismissed.restoreAll} />
                    </View>
                ) : null}

                {section === 'new' && visible.length > 0 ? (
                    <>
                        <SearchRow value={query} onChange={setQuery} placeholder={t('locksmithDashboard.tab.searchPlaceholder')} active={sort !== 'newest' ? 1 : 0} onOpen={() => setSheet(true)} label={t('appointments.filters.button')} testID="locksmith-requests-filters-button" />
                        {sort !== 'newest' ? <FilterChip label={t(`locksmithDashboard.tab.sort.${sort}`)} onClear={() => setSort('newest')} testID="locksmith-requests-filter-chip" /> : null}
                        <View style={{ height: 8 }} />
                        <RequestsFilterSheet
                            visible={sheet}
                            onClose={() => setSheet(false)}
                            title={t('locksmithDashboard.tab.sortTitle')}
                            defaultId="newest"
                            options={SORTS.map((id) => ({ id, label: t(`locksmithDashboard.tab.sort.${id}`) }))}
                            value={sort}
                            onApply={(id) => { setSort(id as Sort); setSheet(false); }}
                        />
                    </>
                ) : null}

                {section === 'new' && shown.length === 0 ? (
                    <View className="items-center" style={{ paddingTop: 40, paddingBottom: 24, paddingHorizontal: 12 }} testID="locksmith-requests-empty">
                        <EmptyStateIcon icon={Radar} />
                        <Text className="font-outfit-semibold text-center" style={{ fontSize: 20, color: '#0B1530', marginTop: 20 }}>
                            {t(visible.length > 0 ? 'appointments.filters.noMatches' : 'locksmithDashboard.list.empty')}
                        </Text>
                        {visible.length === 0 ? (
                            <Text className="font-outfit-regular text-center" style={{ ...TYPE.helper, color: '#6B7490', marginTop: 8, maxWidth: 300 }}>
                                {t(status === 'available' ? 'locksmithDashboard.list.emptySub' : 'locksmithDashboard.requests.emptyOffline')}
                            </Text>
                        ) : null}
                        {visible.length === 0 && status === 'available' ? <ListeningChip label={t('dashboard.mechanic.emptyFeedListening')} /> : null}
                    </View>
                ) : section === 'new' ? (
                    <View className="gap-4">
                        {shown.map((item) => (
                            <LocksmithRequestCard key={item.id} item={item} own={!!item.userId && item.userId === user?.id} onOpen={guard(() => gate.openRequest(item))} onDismiss={guard(() => hide(item.id))} />
                        ))}
                    </View>
                ) : null}
            </ScrollView>
            <UndoToast
                id={hideUndo?.id ?? null}
                label={t('dashboard.mechanic.requestHiddenToast')}
                actionLabel={t('dashboard.attention.undo')}
                onAction={() => { if (hideUndo) dismissed.restore(hideUndo.reqId); setHideUndo(null); }}
                onDone={() => setHideUndo(null)}
                bottom={96}
            />
        </View>
    );
}

/** The badge, the title and the line under it: the same three the other Requests tabs open with. */
function Heading({ quotes = false }: { quotes?: boolean }) {
    const { t } = useTranslation();
    return (
        <>
            <View style={{ marginTop: 8 }}>
                <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                    <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t('locksmithDashboard.tab.badge')}</Text>
                </View>
            </View>
            <Text className="text-gray-900 font-outfit-bold mb-3" style={TYPE.screenTitle}>{t('locksmithDashboard.tab.title')}</Text>
            <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t(quotes ? 'assist.quotesSubtitle' : 'locksmithDashboard.tab.subtitle')}</Text>
        </>
    );
}
