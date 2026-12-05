import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { EarnNudgeStrip } from '@/components/dashboard/MechanicHomeBlocks';
import { OwnerSectionTitle, OwnerSheet, RequestFilterChips, SheetOption } from '@/components/dashboard/OwnerHomeBlocks';
import { VehicleIdsRow } from '@/components/scheduled/ui';
import { VehicleTitle } from '@/components/ui/VehicleTitle';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { PagerRow } from '@/components/ui/PagerRow';
import { AddVaultSheet } from '@/components/vault/AddVaultSheet';
import { ObdReportSheet } from '@/components/vault/ObdReportSheet';
import { RecallsSheet } from '@/components/vault/RecallsSheet';
import { useUser } from '@/context/UserContext';
import type { Vehicle } from '@/lib/dao/interfaces';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import { vehicleVaultDAO, type VaultDocument, type VaultDocumentKind, type VaultItem, type VaultRecalls } from '@/lib/dao/VehicleVaultDAO';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { assistanceTypeRoute, codeFor, useAssistanceTypeCatalog } from '@/lib/assistance-types';
import { nextSteps } from '@/lib/vault/nextStep';
import { MaintenanceTimeline } from '@/components/vault/MaintenanceTimeline';
import { ScreenHeading } from '@/components/ui/ScreenHeading';
import { upcomingMaintenance } from '@/lib/vault/maintenance';
import { VAULT_FILTERS, countByType, documentExpiry, dropRepeatedMileage, filterItems, formatDay, paginate, mergePages, normalizeSummary, type VaultFilter } from '@/lib/vault/history';
import { CalendarClock, Car, CircleDot, FileText, ShieldCheck, TriangleAlert, Video, Wrench } from 'lucide-react-native';

const CARD = { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E3E8F2' } as const;
const PAGE = 50;
/** Rows of the history shown at a time. */
const PAGE_SIZE = 10;

const ICON: Record<VaultItem['type'], keyof typeof Ionicons.glyphMap> = {
    service: 'construct-outline',
    mileage: 'speedometer-outline',
    obd: 'hardware-chip-outline',
    manual: 'create-outline',
    document: 'document-text-outline',
};

function Stat({ label, value }: { label: string; value: string }) {
    return (
        // A soft blue tint with a thin blue line, like the tiles of the vehicle care card on the dashboard.
        <View style={{ ...CARD, flex: 1, padding: 12, backgroundColor: '#F4F8FF', borderColor: '#DCE8FF' }}>
            <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690' }}>{label}</Text>
            <Text className="font-outfit-bold" style={{ fontSize: 17, lineHeight: 23, color: '#0B1530', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        </View>
    );
}

/**
 * The tab navigator keeps a screen it already has and only swaps its params, so opening the records of another vehicle would have shown the
 * one of the first visit. Keyed by the vehicle it was opened with, the screen starts over for each.
 */
export default function VehicleVaultRoute() {
    const { vehicleId } = useLocalSearchParams<{ vehicleId?: string }>();
    return <VehicleVaultScreen key={vehicleId ?? ''} />;
}

/** The vehicle's history: its summary, any safety recalls, the timeline with filters, and the documents the owner keeps. */
function VehicleVaultScreen() {
    const { t, i18n } = useTranslation();
    const { user } = useUser();
    const inset = useTabBarInset();
    const router = useRouter();
    // A hook, so it lives with the others, above any early return.
    const { types: catalog } = useAssistanceTypeCatalog();
    const { vehicleId: paramId } = useLocalSearchParams<{ vehicleId?: string }>();

    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [vehicleId, setVehicleId] = useState<string | null>(paramId ?? null);
    // The vehicle on screen, kept in a ref too so `load` does not change (and refetch) each time it picks one.
    const idRef = useRef<string | null>(paramId ?? null);
    const scrollRef = useRef<ScrollView>(null);
    const historyY = useRef(0);
    const [items, setItems] = useState<VaultItem[]>([]);
    const [nextBefore, setNextBefore] = useState<string | null>(null);
    const [summaryRaw, setSummaryRaw] = useState<Record<string, unknown> | null>(null);
    const [docs, setDocs] = useState<VaultDocument[]>([]);
    const [recalls, setRecalls] = useState<VaultRecalls | null>(null);
    const [filter, setFilterState] = useState<VaultFilter>('all');
    const [page, setPage] = useState(0);
    // A different filter starts again from the first page.
    const setFilter = (f: VaultFilter) => { setFilterState(f); setPage(0); };
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [loadingMore, setLoadingMore] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [addOpen, setAddOpen] = useState(false);
    const [recallsOpen, setRecallsOpen] = useState(false);
    const [addPreset, setAddPreset] = useState<VaultDocumentKind | null>(null);
    const [historyCollapsed, setHistoryCollapsed] = useState(false);
    const [maintenanceCollapsed, setMaintenanceCollapsed] = useState(false);
    // The recalls are secondary: folded until asked for.
    const [recallsCollapsed, setRecallsCollapsed] = useState(true);
    const [recallFocus, setRecallFocus] = useState<string | null>(null);
    const [obdItem, setObdItem] = useState<VaultItem | null>(null);

    const vehicle = vehicles.find((v) => v.id === vehicleId) ?? null;

    const userId = user?.id;
    const load = useCallback(async () => {
        if (!userId) return;
        try {
            const list = await vehicleDAO.getByUser(userId);
            setVehicles(list);
            const id = (idRef.current && list.some((v) => v.id === idRef.current) ? idRef.current : null) ?? list[0]?.id ?? null;
            idRef.current = id;
            setVehicleId(id);
            if (!id) { setState('ready'); return; }
            const [history, documents, rec] = await Promise.all([
                vehicleVaultDAO.getHistory(id, { limit: PAGE }),
                vehicleVaultDAO.listDocuments(id).catch(() => [] as VaultDocument[]),
                // Recalls are an extra: if they cannot be read, the screen simply leaves them out.
                vehicleVaultDAO.getRecalls(id).catch(() => null),
            ]);
            setItems(history.items ?? []);
            setNextBefore(history.nextBefore ?? null);
            setSummaryRaw(history.summary ?? null);
            setDocs(Array.isArray(documents) ? documents : []);
            setRecalls(rec);
            setState('ready');
        } catch {
            setState('error');
        }
    }, [userId]);

    useFocusEffect(useCallback(() => { void load(); }, [load]));

    const loadMore = async () => {
        if (!vehicleId || !nextBefore || loadingMore) return;
        setLoadingMore(true);
        try {
            const page = await vehicleVaultDAO.getHistory(vehicleId, { limit: PAGE, before: nextBefore });
            setItems((cur) => mergePages(cur, page.items ?? []));
            setNextBefore(page.nextBefore ?? null);
        } catch {
            /* the button stays: tapping it again retries */
        } finally {
            setLoadingMore(false);
        }
    };

    const summary = useMemo(() => normalizeSummary(summaryRaw, items), [summaryRaw, items]);
    // The same odometer figure repeated by several requests is noise: the timeline keeps the first of each.
    const visibleItems = useMemo(() => dropRepeatedMileage(items), [items]);
    const counts = useMemo(() => countByType(visibleItems), [visibleItems]);
    const shown = useMemo(() => filterItems(visibleItems, filter), [visibleItems, filter]);
    const pager = paginate(shown, page, PAGE_SIZE);
    const [recallsPage, setRecallsPage] = useState(0);
    const recallPager = paginate(recalls?.recalls ?? [], recallsPage, PAGE_SIZE);
    // A new page of the history starts at the top of the list, not wherever the pager was.
    const goToPage = (n: number) => { setPage(n); scrollRef.current?.scrollTo({ y: Math.max(0, historyY.current - 12), animated: true }); };
    const chips = VAULT_FILTERS
        .filter((f) => f === 'all' || counts[f] > 0)
        .map((f) => ({ id: f, label: t(`vault.filter.${f}`), count: f === 'all' ? visibleItems.length : counts[f as keyof typeof counts] }));

    const dateOf = (iso: string) => {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString(i18n.language, d.getFullYear() === new Date().getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
    };
    const miles = (n: number) => t('vault.miles', { miles: n.toLocaleString('en-US') });

    const titleOf = (i: VaultItem) => {
        if (i.type === 'mileage') return i.mileage != null ? t('vault.item.mileage', { miles: i.mileage.toLocaleString('en-US') }) : t('vault.item.mileageNoValue');
        const raw = i.title?.trim();
        // A service can arrive titled with the bare assistance type ("immediate"): say it in words.
        if (raw && /^(immediate|scheduled|videocall|video_call)$/i.test(raw)) return t(`vault.assistance.${raw.toLowerCase().replace('_', '')}`);
        return raw || t(`vault.item.${i.type}`);
    };
    const subOf = (i: VaultItem) => {
        const parts: string[] = [];
        if (i.type === 'obd') {
            const codes = (i.details as { codes?: unknown } | null | undefined)?.codes;
            // The title already lists the codes when it says "OBD codes: …": do not repeat them under it.
            if (Array.isArray(codes) && codes.length && !(i.title ?? '').includes(String(codes[0]))) parts.push(codes.slice(0, 4).join(', '));
        }
        const provider = (i.details as { provider?: unknown } | null | undefined)?.provider;
        if (typeof provider === 'string' && provider) parts.push(provider);
        if (i.type !== 'mileage' && i.mileage != null) parts.push(miles(i.mileage));
        return parts.join(' · ');
    };

    if (state === 'loading') {
        return <View className="flex-1 items-center justify-center" style={{ backgroundColor: '#F6F8FC' }}><ActivityIndicator color="#0047AB" /></View>;
    }

    const recallCount = recalls?.status === 'ok' ? recalls.recalls.length : 0;
    // The two ways to ask for help go straight to their own flow: a video call, or a scheduled service.
    const goTo = (code: 'videocall' | 'scheduled') => () => {
        const item = catalog.find((c) => codeFor(c) === code);
        const route = item ? assistanceTypeRoute(item) : undefined;
        // The vehicle of this vault goes along, so the flow opens with it already chosen.
        if (route) router.push({ ...route, params: { ...route.params, vehicleId: vehicleId ?? undefined } });
        else router.push('/(tabs)/request-assistance' as never);
    };
    const toVideo = goTo('videocall');
    const toSchedule = goTo('scheduled');
    const openAdd = (kind: VaultDocumentKind | null) => () => { setAddPreset(kind); setAddOpen(true); };
    const maintenance = upcomingMaintenance({ items, mileage: summary.mileage });
    const tips = nextSteps({ items, docs, lastServiceAt: summary.lastServiceAt, recallCount, maintenance, tiresMissing: !!vehicle && !vehicle.frontTires }).map((st) => {
        const key = st.kind === 'docExpiring' ? `docExpiring:${st.title}` : st.kind;
        // A timestamp of the last service: shown in the owner's own day, the same as the "Last service" figure above.
        const dated = st.kind === 'schedule' && st.lastServiceAt ? dateOf(st.lastServiceAt) || null : null;
        const text = t(`vault.next.${st.kind}.text`, {
            title: 'title' in st ? st.title : '',
            what: st.kind === 'noRecord' ? t(`vault.next.noRecord.what.${st.what}`) : '',
            context: st.kind === 'docExpiring' && st.expired ? 'expired' : undefined,
        });
        // The key figure of the tip goes in a badge on its label line, not inside the sentence.
        const figure =
            st.kind === 'obd' || st.kind === 'recalls' ? t(`vault.next.${st.kind}.figure`, { count: st.count })
            : st.kind === 'due' ? t('vault.next.due.figure', { count: st.months })
            : st.kind === 'docExpiring' ? t(st.expired ? 'vault.next.docExpiring.figure_expired' : 'vault.next.docExpiring.figure', { count: st.days })
            : dated ? t('vault.next.schedule.figure', { date: dated })
            : undefined;
        const label = t(`vault.next.${st.kind}.label`);
        switch (st.kind) {
            case 'obd': return { key, icon: Video, label, text, figure, cta: t('vault.next.video.cta'), onPress: toVideo };
            case 'video': return { key, icon: Video, label, text, figure, cta: t('vault.next.video.cta'), onPress: toVideo };
            case 'due': return { key, icon: CalendarClock, label, text, figure, cta: t('vault.next.schedule.cta'), onPress: toSchedule };
            case 'schedule': return { key, icon: CalendarClock, label, text, figure, cta: t('vault.next.schedule.cta'), onPress: toSchedule };
            case 'recalls': return { key, icon: TriangleAlert, label, text, figure, cta: t('vault.next.recalls.cta'), onPress: () => { setRecallFocus(null); setRecallsOpen(true); } };
            case 'docExpiring': return { key, icon: FileText, label, text, figure, cta: t('vault.next.docExpiring.cta'), onPress: openAdd('insurance') };
            case 'tireSize': return { key, icon: CircleDot, label, text, figure, cta: t('vault.next.tireSize.cta'), onPress: () => router.push({ pathname: '/(tabs)/vehicles', params: { edit: vehicle?.id ?? '', section: 'tires' } } as never) };
            case 'noRecord': return { key, icon: Wrench, label, text, figure, cta: t('vault.next.noRecord.cta'), onPress: openAdd(null) };
            case 'noInsurance': return { key, icon: ShieldCheck, label, text, figure, cta: t('vault.next.noInsurance.cta'), onPress: openAdd('insurance') };
            default: return { key, icon: FileText, label, text, figure, cta: t('vault.next.empty.cta'), onPress: openAdd(null) };
        }
    });

    return (
        <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
            <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 20, paddingBottom: 32 + inset }} showsVerticalScrollIndicator={false}>
                {/* The start every main screen has: badge, title, and what it is for. */}
                <ScreenHeading badge={t('vault.hero.badge')} title={t('vault.hero.title')} subtitle={t('vault.hero.subtitle')} />
                {vehicle ? (
                    <TouchableOpacity onPress={() => vehicles.length > 1 && setPickerOpen(true)} disabled={vehicles.length < 2} activeOpacity={0.8} accessibilityRole="button" style={{ ...CARD, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                        <View style={{ flex: 1 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 17, color: '#0B1530' }} numberOfLines={1}><VehicleTitle vehicle={vehicle} /></Text>
                            <VehicleIdsRow plate={vehicle.plate} vin={vehicle.vin} plateLabel={t('requestAssistance.selectVehicle.plate')} />
                        </View>
                        {vehicles.length > 1 ? <Ionicons name="chevron-down" size={20} color="#6B7690" /> : null}
                    </TouchableOpacity>
                ) : (
                    <View style={{ ...CARD, padding: 18 }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 17, color: '#0B1530' }}>{t('vault.noVehicle.title')}</Text>
                        <Text className="font-outfit-regular" style={{ fontSize: 15, color: '#6B7690', marginTop: 4 }}>{t('vault.noVehicle.body')}</Text>
                    </View>
                )}

                {state === 'error' ? (
                    <View style={{ ...CARD, padding: 18, marginBottom: 12 }}>
                        <Text className="font-outfit-regular" style={{ fontSize: 15, color: '#6B7690' }}>{t('vault.loadFailed')}</Text>
                        <TouchableOpacity onPress={() => { setState('loading'); void load(); }} activeOpacity={0.8} accessibilityRole="button" style={{ marginTop: 12, minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }}>{t('vault.retry')}</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {vehicle && state === 'ready' ? (
                    <>
                        <View className="flex-row" style={{ gap: 8, marginBottom: 12 }}>
                            {summary.services != null ? <Stat label={t('vault.stat.services')} value={String(summary.services)} /> : null}
                            {summary.mileage != null ? <Stat label={t('vault.stat.mileage')} value={miles(summary.mileage)} /> : null}
                            {summary.lastServiceAt ? <Stat label={t('vault.stat.lastService')} value={dateOf(summary.lastServiceAt)} /> : null}
                        </View>

                        {/* What to do next, read from the history: the same swipeable strip as the dashboard's tips. */}
                        <View style={{ marginTop: 6, marginBottom: 20 }}>
                            <OwnerSectionTitle title={t('vault.next.title')} />
                            <EarnNudgeStrip nudge={{ tips: tips }} />
                        </View>

                        {/* What comes next, as a vertical timeline: typical intervals read against the history and the mileage. */}
                        {maintenance.length > 0 ? (
                            <View style={{ marginBottom: 20 }}>
                                <OwnerSectionTitle title={t('vault.maintenance.title')} badge={maintenance.filter((m) => m.state === 'overdue').length} collapsed={maintenanceCollapsed} onToggle={() => setMaintenanceCollapsed((v) => !v)} />
                                {!maintenanceCollapsed ? <MaintenanceTimeline steps={maintenance} mileage={summary.mileage} onSchedule={toSchedule} /> : null}
                            </View>
                        ) : null}

                        <View onLayout={(e) => { historyY.current = e.nativeEvent.layout.y; }}>
                        <OwnerSectionTitle title={t('vault.history')} badge={visibleItems.length} badgeTone="neutral" collapsed={historyCollapsed} onToggle={() => setHistoryCollapsed((v) => !v)} />
                        </View>
                        {!historyCollapsed ? (
                            <>
                        {visibleItems.length > 0 && chips.length > 2 ? <RequestFilterChips selected={filter} onSelect={setFilter} chips={chips} /> : null}

                        {shown.length === 0 ? (
                            <View style={{ ...CARD, padding: 18 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530' }}>{t('vault.empty.title')}</Text>
                                <Text className="font-outfit-regular" style={{ fontSize: 15, color: '#6B7690', marginTop: 4 }}>{t('vault.empty.body')}</Text>
                            </View>
                        ) : (
                            <View style={{ ...CARD, paddingHorizontal: 14 }}>
                                {pager.items.map((i, idx) => (
                                    <TouchableOpacity key={i.id} onPress={i.type === 'obd' ? () => setObdItem(i) : undefined} disabled={i.type !== 'obd'} activeOpacity={0.7} accessibilityRole={i.type === 'obd' ? 'button' : undefined} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: '#EDF0F6' }} testID={i.type === 'obd' ? 'vault-obd-row' : undefined}>
                                        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center' }}>
                                            <Ionicons name={ICON[i.type]} size={19} color="#1E56E3" />
                                        </View>
                                        <View style={{ flex: 1, minWidth: 0 }}>
                                            <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530' }}>{titleOf(i)}</Text>
                                            {subOf(i) ? <Text className="font-outfit-regular" style={{ fontSize: 14, color: '#6B7690', marginTop: 1 }}>{subOf(i)}</Text> : null}
                                            {i.type === 'manual' ? (
                                                <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: '#EAF1FF' }}>
                                                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#1E56E3' }}>{t('vault.addedByYou')}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <View style={{ alignItems: 'flex-end', gap: 6 }}>
                                            <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690' }}>{dateOf(i.at)}</Text>
                                            {i.type === 'obd' ? <Ionicons name="chevron-forward" size={16} color="#9AA3B8" /> : null}
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                        {shown.length > PAGE_SIZE || nextBefore ? (
                            <PagerRow
                                testID="vault-pager"
                                rangeText={`${t('vault.pager.range', { from: pager.from, to: pager.to, total: pager.total })}${nextBefore ? '+' : ''}`}
                                canPrev={pager.page > 0}
                                // On the last loaded page, "next" fetches more from the backend first.
                                canNext={pager.page < pager.pages - 1 || !!nextBefore}
                                loading={loadingMore}
                                onPrev={() => goToPage(pager.page - 1)}
                                onNext={async () => {
                                    if (pager.page >= pager.pages - 1 && nextBefore) await loadMore();
                                    goToPage(pager.page + 1);
                                }}
                                prevLabel={t('vault.pager.prev')}
                                nextLabel={t('vault.pager.next')}
                            />
                        ) : null}

                            </>
                        ) : null}

                        {docs.length > 0 ? (
                            <>
                                <Text className="font-outfit-bold" style={{ fontSize: 13, letterSpacing: 1, color: '#8C96AE', marginTop: 20, marginBottom: 8 }}>{t('vault.documents').toUpperCase()} · {docs.length}</Text>
                                <View style={{ ...CARD, paddingHorizontal: 14 }}>
                                    {docs.map((d, idx) => {
                                        const ex = documentExpiry(d);
                                        const badge = ex.state === 'none' ? null : ex.state === 'valid' ? { text: t('vault.expiry.valid'), bg: '#E4F6EC', fg: '#157A3E' } : ex.state === 'soon' ? { text: t('vault.expiry.soon', { count: ex.days }), bg: '#FFF1D6', fg: '#8A5200' } : { text: t('vault.expiry.expired'), bg: '#FCE4E4', fg: '#A32D2D' };
                                        return (
                                            <TouchableOpacity key={d.id} onPress={() => d.fileUrl ? void Linking.openURL(d.fileUrl) : undefined} activeOpacity={0.8} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: '#EDF0F6' }}>
                                                <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center' }}>
                                                    <Ionicons name="document-text-outline" size={19} color="#1E56E3" />
                                                </View>
                                                <View style={{ flex: 1, minWidth: 0 }}>
                                                    <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530' }} numberOfLines={1}>{d.title}</Text>
                                                    <Text className="font-outfit-regular" style={{ fontSize: 14, color: '#6B7690' }}>{t(`vault.docKind.${d.kind}`)}{d.expiresAt ? ` · ${t('vault.expiresOn', { date: dateOf(d.expiresAt) })}` : ''}</Text>
                                                </View>
                                                {badge ? (
                                                    <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: badge.bg }}>
                                                        <Text className="font-outfit-bold" style={{ fontSize: 13, color: badge.fg }}>{badge.text}</Text>
                                                    </View>
                                                ) : null}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </>
                        ) : null}

                        {recallCount > 0 ? (
                            <View style={{ marginTop: 20 }} testID="vault-recalls">
                                <OwnerSectionTitle title={t('vault.recalls.heading')} badge={recallCount} badgeTone="neutral" collapsed={recallsCollapsed} onToggle={() => setRecallsCollapsed((v) => !v)} />
                                {!recallsCollapsed ? (
                                    <>
                                        <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: '#6B7690', marginBottom: 10 }}>{t('vault.recalls.body')}</Text>
                                        <View style={{ ...CARD, paddingHorizontal: 14 }}>
                                            {recallPager.items.map((r, idx) => {
                                                const id = r.campaignNumber ?? String(idx);
                                                return (
                                                    <TouchableOpacity key={id} onPress={() => { setRecallFocus(id); setRecallsOpen(true); }} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: '#EDF0F6' }}>
                                                        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#FFF1D6', alignItems: 'center', justifyContent: 'center' }}>
                                                            <Ionicons name="warning-outline" size={19} color="#8A5200" />
                                                        </View>
                                                        <View style={{ flex: 1, minWidth: 0 }}>
                                                            {formatDay(r.reportedOn, i18n.language) ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690' }}>{t('vault.recalls.reportedOn', { date: formatDay(r.reportedOn, i18n.language) })}</Text> : null}
                                                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#0B1530' }} numberOfLines={2}>{r.component || t('vault.recalls.noComponent')}</Text>
                                                            {r.campaignNumber ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690' }}>{r.campaignNumber}</Text> : null}
                                                        </View>
                                                        <Ionicons name="chevron-forward" size={16} color="#9AA3B8" />
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                        {(recalls?.recalls.length ?? 0) > PAGE_SIZE ? (
                                            <PagerRow
                                                testID="recalls-pager"
                                                rangeText={t('vault.pager.range', { from: recallPager.from, to: recallPager.to, total: recallPager.total })}
                                                canPrev={recallPager.page > 0}
                                                canNext={recallPager.page < recallPager.pages - 1}
                                                onPrev={() => setRecallsPage(recallPager.page - 1)}
                                                onNext={() => setRecallsPage(recallPager.page + 1)}
                                                prevLabel={t('vault.pager.prev')}
                                                nextLabel={t('vault.pager.next')}
                                            />
                                        ) : null}
                                    </>
                                ) : null}
                            </View>
                        ) : null}

                        <TouchableOpacity onPress={() => { setAddPreset(null); setAddOpen(true); }} activeOpacity={0.85} accessibilityRole="button" style={{ marginTop: 12 }} testID="vault-add">
                            <View style={{ borderRadius: BUTTON_RADIUS, backgroundColor: '#1E56E3', paddingVertical: 15, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                                <Ionicons name="add" size={20} color="#FFFFFF" />
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#FFFFFF' }}>{t('vault.add.button')}</Text>
                            </View>
                        </TouchableOpacity>
                    </>
                ) : null}
            </ScrollView>

            <OwnerSheet visible={pickerOpen} title={t('dashboard.user.vehicleCare.switchTitle')} onClose={() => setPickerOpen(false)}>
                <View style={{ gap: 10 }}>
                    {vehicles.map((v) => (
                        <SheetOption key={v.id} icon={Car} title={<VehicleTitle vehicle={v} />} selected={v.id === vehicleId} onPress={() => { idRef.current = v.id ?? null; setVehicleId(v.id ?? null); setPickerOpen(false); setFilter('all'); setState('loading'); void load(); }} />
                    ))}
                </View>
            </OwnerSheet>
            <RecallsSheet focusId={recallFocus} visible={recallsOpen} recalls={recalls?.recalls ?? []} onClose={() => setRecallsOpen(false)} />
            <ObdReportSheet item={obdItem} onClose={() => setObdItem(null)} />
            <AddVaultSheet preset={addPreset} visible={addOpen} onClose={() => setAddOpen(false)} vehicleId={vehicleId} onSaved={() => void load()} />
        </View>
    );
}
