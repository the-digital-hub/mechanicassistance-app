import { AttentionTimer } from '@/components/dashboard/AttentionExtras';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { FLOATING_FOOTER } from '@/lib/ui/floatingFooter';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, Calendar, Car, Check, Clock, DollarSign, Hourglass, Lock, MessageSquare, Send, ShieldCheck, Wrench, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { CARD_STYLE, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { MarketplaceRequest } from '@/lib/dao/interfaces';
import { parseAttachments } from '@/lib/media/attachments';
import { apiErrorCode } from '@/lib/payments/cardRequired';
import { declineRequest } from '@/lib/scheduled/declined';
import { dateFromKey, formatMinutes } from '@/lib/scheduled/draft';
import { money, parseSentQuote, splitQuoteDescription } from '@/lib/scheduled/offers';
import { TYPE } from '@/lib/ui/type';
import { refLabel } from '@/lib/refCode';
import {
    amountOf,
    arrivalTimes,
    buildQuoteOffer,
    distanceLabel,
    DURATIONS,
    offerSubmitProblem,
    parseRequestNotes,
    quoteProblem,
    quoteTotals,
    requestDays,
    vehicleLabel,
    WARRANTIES,
    type QuoteDraft,
    calendarDate,
} from '@/lib/scheduled/provider';

type ViewId = 'details' | 'quote' | 'review' | 'sent' | 'decline' | 'declined' | 'awarded' | 'notselected' | 'closed';

const DECLINE_REASONS = ['far', 'dates', 'services', 'other'] as const;
const BORDER = '#E4EAF5';

/**
 * The tab navigator keeps a screen it already has and only swaps its params, so a second "Quote this job" would have landed on whatever the
 * first visit left (details, a sent quote). Keyed by what it was opened with, the screen starts over every time it is opened.
 */
export default function ScheduledRequestRoute() {
    const { requestId, quote, decline } = useLocalSearchParams<{ requestId: string; decline?: string; quote?: string }>();
    return <ScheduledRequestScreen key={`${requestId ?? ''}|${quote ?? ''}|${decline ?? ''}`} />;
}

/** Provider side of a scheduled request, as in the design: details → quote → review → sent, plus the outcomes. */
function ScheduledRequestScreen() {
    // The fixed bar (total + Review) steps aside while typing: behind the keyboard it was only a blur.
    const keyboardOpen = useKeyboardOpen();
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const { requestId, decline, quote } = useLocalSearchParams<{ requestId: string; decline?: string; quote?: string }>();
    // Coming from "Send quote" on a card: the quote opens by itself, once.
    const quoteOpened = useRef(false);

    const [request, setRequest] = useState<MarketplaceRequest | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    // From "Send quote" on a card it starts on the quote itself, so no other screen (or title) shows first.
    const [view, setView] = useState<ViewId>(quote ? 'quote' : 'details');
    const [q, setQ] = useState<QuoteDraft | null>(null);
    const [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    // The parts choices are all shown until one is picked; then only that one stays, with the amount under it, until it is tapped again.
    const [partsOpen, setPartsOpen] = useState(true);
    const [reason, setReason] = useState<(typeof DECLINE_REASONS)[number] | null>(null);
    const [sentTotal, setSentTotal] = useState<number | null>(null);

    const notes = useMemo(() => parseRequestNotes(request?.notes, request?.date), [request]);
    const days = useMemo(() => requestDays(notes.days, request?.date), [notes.days, request?.date]);
    const times = useMemo(() => arrivalTimes(notes.window, notes.startTime), [notes.window, notes.startTime]);

    /** A quote to start from: every requested service on, nothing priced, the first arrival that is still ahead. */
    const blankQuote = useCallback((r: MarketplaceRequest): QuoteDraft => {
        const n = parseRequestNotes(r.notes, r.date);
        const ds = requestDays(n.days, r.date);
        const ts = arrivalTimes(n.window, n.startTime);
        const names = (r.services ?? []).map((s) => s.name).filter(Boolean);
        const now = Date.now();
        const aheadAt = (key: string, m: number) => { const d = dateFromKey(key); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.getTime() > now; };
        // The first day that still has an arrival ahead (a day that is over is not offered); else the first day of the request.
        const dayKey = ds.find((k) => ts.some((m) => aheadAt(k, m))) ?? ds[0] ?? '';
        const firstAhead = dayKey ? ts.find((m) => aheadAt(dayKey, m)) : undefined;
        return {
            lines: (names.length ? names : [r.title || t('scheduledProvider.title')]).map((name) => ({ name, on: true, price: '' })),
            // No parts option picked yet: the technician has to choose one.
            partsIncluded: true,
            partsPrice: '',
            day: dayKey,
            time: firstAhead ?? ts[0] ?? null,
            durationId: '2h',
            warrantyId: '90d',
            message: '',
        };
    }, [t]);

    const load = useCallback(async () => {
        if (!requestId) return;
        try {
            const r = await assistanceDAO.getMarketplaceRequest(requestId);
            setRequest(r);
            setFailed(false);
            setQ((prev) => prev ?? (r ? blankQuote(r) : null));
            const status = r?.myOffer?.status;
            setView((cur) => {
                // Still on the screen it started on: "details", or the quote it opened with.
                if (cur !== 'details' && !(cur === 'quote' && quote && !quoteOpened.current)) return cur;
                if (!r) return 'closed';
                if (status === 'accepted') return 'awarded';
                if (status === 'not_selected') return 'notselected';
                if (status === 'expired' || status === 'withdrawn') return 'closed';
                if (status === 'submitted') return decline ? 'decline' : 'sent';
                if (quote && !quoteOpened.current) { quoteOpened.current = true; return 'quote'; }
                return cur;
            });
        } catch (error) {
            console.error('Failed to load the scheduled request:', error);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [requestId, blankQuote]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const toRequests = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/assist'));

    const TITLES: Record<ViewId, string> = {
        details: t('scheduledProvider.titles.details'),
        quote: t('scheduledProvider.titles.quote'),
        review: t('scheduledProvider.titles.review'),
        sent: t('scheduledProvider.titles.sent'),
        decline: t('scheduledProvider.titles.decline'),
        declined: t('scheduledProvider.titles.declined'),
        awarded: t('scheduledProvider.titles.awarded'),
        notselected: t('scheduledProvider.titles.closed'),
        closed: t('scheduledProvider.titles.closed'),
    };
    const BACK: Partial<Record<ViewId, ViewId>> = { quote: 'details', review: 'quote', decline: 'details' };
    const onBack = () => {
        setNotice(null);
        const prev = BACK[view];
        if (prev) setView(prev);
        else toRequests();
    };
    const header = <WizardHeader title={TITLES[view]} onBack={onBack} />;

    const patch = (p: Partial<QuoteDraft>) => setQ((cur) => (cur ? { ...cur, ...p } : cur));
    const setLine = (i: number, p: Partial<QuoteDraft['lines'][number]>) =>
        setQ((cur) => (cur ? { ...cur, lines: cur.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) } : cur));

    const send = async () => {
        if (!requestId || !q || busy) return;
        setBusy(true);
        setNotice(null);
        try {
            await assistanceDAO.submitOffer(requestId, buildQuoteOffer(q));
            setSentTotal(quoteTotals(q).total);
            setView('sent');
            setConfirmed(false);
            void load();
        } catch (error) {
            const kind = offerSubmitProblem(apiErrorCode(error));
            if (kind === 'closed') {
                setView('closed');
                return;
            }
            setNotice(kind === 'generic' ? t('scheduledProvider.errors.generic') : t(`scheduledProvider.errors.${kind}`, { defaultValue: t(`scheduledProvider.problems.${kind}.body`) }));
        } finally {
            setBusy(false);
        }
    };

    if (loading) {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <View className="flex-1 items-center justify-center"><ActivityIndicator color={SC.blue} /></View>
            </View>
        );
    }

    if (!request || !q) {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Outcome icon={Hourglass} tone="amber" title={failed ? t('scheduledProvider.errors.loadTitle') : t('scheduledProvider.expired.title')} sub={failed ? t('scheduledProvider.errors.load') : t('scheduledProvider.expired.sub')} footer={<Primary label={t('scheduledProvider.back')} onPress={toRequests} />} />
            </View>
        );
    }

    const services = request.services ?? [];
    const photos = parseAttachments(request.photos);
    const closes = request.offersCloseAt ? new Date(request.offersCloseAt) : null;
    const hoursLeft = closes ? Math.max(0, Math.round((closes.getTime() - Date.now()) / 3600000)) : null;
    const closesLabel = closes && !isNaN(closes.getTime())
        ? closes.toLocaleString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : '—';
    const vehicle = vehicleLabel(request);
    const dist = distanceLabel(request.distanceMiles);
    const whenLabel = notes.days || (calendarDate(request.date)?.toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' }) ?? '');
    const mine = request.myOffer;
    const totals = quoteTotals(q);
    // Besides what the quote itself needs, the technician has to say how the parts are handled before going on.
    const problem = quoteProblem(q) ?? (q.partsMode ? null : 'partsChoice');
    const dayLabel = (key: string) => dateFromKey(key).toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' });
    const sentSplit = splitQuoteDescription(mine?.description);
    const sent = parseSentQuote(mine?.description);
    const sentMinutes = mine?.proposedStart && mine?.proposedEnd
        ? Math.round((Date.parse(mine.proposedEnd) - Date.parse(mine.proposedStart)) / 60000)
        : null;
    const sentDuration = sentMinutes && sentMinutes > 0 ? `${+(sentMinutes / 60).toFixed(1)} h` : '—';
    const sentPrice = mine?.price ? amountOf(String(mine.price)) : sentTotal;
    /** Is this arrival (a day of the request at a time of day) still ahead? One that has passed cannot be proposed. */
    const slotAhead = (dayKey: string, minutes: number) => {
        const d = dateFromKey(dayKey);
        d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
        return d.getTime() > Date.now();
    };
    // The quote was sent with an arrival that has since gone by: the customer could no longer take it as it is.
    const sentArrivalPassed = !!mine?.proposedStart && Date.parse(mine.proposedStart) <= Date.now();
    const slotOf = (iso?: string | null) => {
        const d = iso ? new Date(iso) : null;
        return d && !isNaN(d.getTime())
            ? `${d.toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' })} · ${formatMinutes(d.getHours() * 60 + d.getMinutes())}`
            : '—';
    };

    /** Everything the technician was shown about the request (vehicle, services, when, where, symptoms, photos): the same on the details and on the sent quote. */
    const requestDetails = (
        <>
                <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                    <SummaryRow icon={Car} label={t('scheduledProvider.vehicle')} value={vehicle || '—'} sub={request.vehicle?.vin ? `VIN ${request.vehicle.vin}` : undefined} />
                    <View className="flex-row" style={{ padding: 16, paddingBottom: 13, gap: 12, borderBottomWidth: 1, borderBottomColor: SC.borderSoft }}>
                        <IconBox icon={Wrench} size={36} />
                        <View className="flex-1">
                            <View className="flex-row items-center" style={{ gap: 7, marginBottom: 2 }}>
                                <Text className="font-outfit-semibold" style={{ fontSize: 13, color: SC.muted }}>{t('scheduledProvider.servicesRequested')}</Text>
                                <View className="items-center justify-center" style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: SC.blue }}><Text className="font-outfit-bold" style={{ fontSize: 13, color: '#FFFFFF' }}>{services.length}</Text></View>
                            </View>
                            <View style={{ gap: 12, marginTop: 8 }}>
                                {services.map((s) => (
                                    <View key={s.name} className="flex-row items-start" style={{ gap: 9 }}>
                                        <View className="items-center justify-center" style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: SC.blueSoft }}><Check size={12} color={SC.blue} strokeWidth={3} /></View>
                                        <View className="flex-1">
                                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.text }}>{s.quantity && s.quantity > 1 ? `${s.name} ×${s.quantity}` : s.name}</Text>
                                            {notes.serviceNotes[s.name] ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted, marginTop: 1 }}>{t('scheduledProvider.customerNote', { note: notes.serviceNotes[s.name] })}</Text> : null}
                                        </View>
                                    </View>
                                ))}
                                {notes.other ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted }}>{t('scheduledProvider.otherRequest', { note: notes.other })}</Text> : null}
                            </View>
                        </View>
                    </View>
                    <SummaryRow icon={Calendar} label={t('scheduledProvider.when')} value={whenLabel || '—'} sub={notes.window ? t('scheduledProvider.between', { window: notes.window }) : notes.startTime ? t('scheduledProvider.startingAt', { time: notes.startTime }) : undefined} />
                    <SummaryRow icon={Lock} label={notes.mode === 'workshop' ? t('scheduledProvider.locationShop') : t('scheduledProvider.locationClient')} value={request.zip || '—'} sub={t('scheduledProvider.areaHint')} last={!dist} />
                    {dist ? <SummaryRow icon={Clock} label={t('scheduledProvider.distance')} value={dist} last /> : null}
                </View>

                {notes.symptoms || photos.length > 0 ? (
                    <View style={{ ...CARD_STYLE, padding: 16 }}>
                        {notes.symptoms ? (
                            <>
                                <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted }}>{t('scheduledProvider.symptoms')}</Text>
                                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 21, color: SC.text, marginTop: 6 }}>{notes.symptoms}</Text>
                            </>
                        ) : null}
                        {photos.length > 0 ? (
                            <>
                                <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted, marginTop: notes.symptoms ? 14 : 0 }}>{t('scheduledProvider.evidence')}</Text>
                                <View className="flex-row flex-wrap" style={{ gap: 8, marginTop: 8 }}>
                                    {photos.map((p, i) => (
                                        <View key={`${p.url}-${i}`} className="items-center justify-center" style={{ width: '31.5%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: SC.blueSoft }}>
                                            {p.type === 'photo' ? <Image source={{ uri: p.url }} style={{ width: '100%', height: '100%' }} /> : <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.blue }}>{t('scheduledProvider.video')}</Text>}
                                        </View>
                                    ))}
                                </View>
                            </>
                        ) : null}
                    </View>
                ) : null}
        </>
    );

    // ───────────── Outcomes ─────────────
    if (view === 'declined') {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Outcome icon={Check} title={t('scheduledProvider.declined.title')} sub={t('scheduledProvider.declined.sub')} footer={<Primary label={t('scheduledProvider.back')} onPress={toRequests} />} />
            </View>
        );
    }
    if (view === 'awarded') {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Outcome icon={Check} tone="green" title={t('scheduledProvider.awarded.title')} sub={t('scheduledProvider.awarded.sub')} footer={<Primary tone="green" label={t('scheduledProvider.awarded.cta')} onPress={() => router.replace('/(tabs)/appointments')} />}>
                    <KV rows={[[t('scheduledProvider.sentRows.arrival'), slotOf(mine?.proposedStart)], [t('scheduledProvider.sentRows.quote'), money(mine?.price)], [t('scheduledProvider.awarded.payment'), t('scheduledProvider.awarded.paymentValue')]]} />
                </Outcome>
            </View>
        );
    }
    if (view === 'notselected') {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Outcome icon={Ban} tone="amber" title={t('scheduledProvider.notSelected.title')} sub={t('scheduledProvider.notSelected.sub')} footer={<Primary label={t('scheduledProvider.back')} onPress={toRequests} />}>
                    <Note>{t('scheduledProvider.notSelected.tip')}</Note>
                </Outcome>
            </View>
        );
    }
    if (view === 'closed') {
        // The technician's own quote expired (the server expires a quote when the arrival it proposed begins) while the request may still take quotes.
        const ownExpired = mine?.status === 'expired';
        const windowOpen = !!closes && closes.getTime() > Date.now();
        const withdrawn = mine?.status === 'withdrawn';
        const title = withdrawn ? t('scheduledProvider.withdrawn.title') : ownExpired ? t('scheduledProvider.expiredQuote.title') : t('scheduledProvider.expired.title');
        const sub = withdrawn ? t('scheduledProvider.withdrawn.sub') : ownExpired ? t(windowOpen ? 'scheduledProvider.expiredQuote.subOpen' : 'scheduledProvider.expiredQuote.sub') : t('scheduledProvider.expired.sub');
        const rows: [string, string][] = ownExpired
            ? [
                ...(mine?.proposedStart ? [[t('scheduledProvider.sentRows.arrival'), slotOf(mine.proposedStart)] as [string, string]] : []),
                ...(mine?.price ? [[t('scheduledProvider.sentRows.quote'), money(mine.price)] as [string, string]] : []),
                [t('scheduledProvider.expired.request'), refLabel(request.refCode, request.id)],
            ]
            : [[t('scheduledProvider.expired.closed'), closesLabel], [t('scheduledProvider.expired.request'), refLabel(request.refCode, request.id)]];
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Outcome
                    icon={Hourglass}
                    tone="amber"
                    title={title}
                    sub={sub}
                    footer={ownExpired && windowOpen ? (
                        <View style={{ gap: 10 }}>
                            <Primary label={t('scheduledProvider.expiredQuote.sendNew')} onPress={() => setView('quote')} />
                            <TouchableOpacity onPress={toRequests} activeOpacity={0.8} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 56, borderRadius: 14, backgroundColor: '#E6EAF2' }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('scheduledProvider.back')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : <Primary label={t('scheduledProvider.back')} onPress={toRequests} />}
                >
                    <KV rows={rows} />
                </Outcome>
            </View>
        );
    }
    if (view === 'sent') {
        const warrantyId = WARRANTIES.find((w) => w.days === mine?.warrantyDays)?.id;
        const sentItems = sentSplit.items;
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: 24, gap: 14 }}>
                    {/* Where it stands: sent, waiting for the customer, and until when. */}
                    <View style={{ ...CARD_STYLE, padding: 16, gap: 14 }}>
                        <View className="flex-row items-center" style={{ gap: 12 }}>
                            <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: SC.blueSoft }}><Send size={22} color={SC.blue} /></View>
                            <View className="flex-1" style={{ minWidth: 0 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: SC.text }}>{t('scheduledProvider.sent.title')}</Text>
                                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: SC.muted }}>{t('scheduledProvider.sent.sub')}</Text>
                            </View>
                        </View>
                        {/* The deadline and the time left in one panel: the day it closes with its status, and under it how long is left. */}
                        <View style={{ padding: 12, borderRadius: 14, backgroundColor: SC.blueSoft }}>
                            <View className="flex-row items-center" style={{ gap: 12 }}>
                                <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF' }}><Clock size={18} color={SC.blue} /></View>
                                <View className="flex-1" style={{ minWidth: 0 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.9, color: SC.blue }}>{t('scheduledProvider.sent.decidesBy')}</Text>
                                    <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: SC.blueDark }}>{closesLabel}</Text>
                                </View>
                                <Pill bg={SC.amberSoft} fg={SC.amberText}>{t('scheduledProvider.sent.waiting')}</Pill>
                            </View>
                            {/* The time left lines up with the text above (icon 38 + gap 12), not with the icon. */}
                            {request.offersCloseAt ? (
                                <View style={{ marginTop: 10, paddingTop: 2, paddingLeft: 50, borderTopWidth: 1, borderTopColor: 'rgba(30,86,227,0.15)' }}>
                                    <AttentionTimer inline spec={{ deadline: request.offersCloseAt, urgentUnderMinutes: 120, label: (time) => t('scheduledProvider.quoteCard.decides', { time }) }} />
                                </View>
                            ) : null}
                        </View>
                    </View>

                    {sentArrivalPassed ? (
                        <View className="flex-row" style={{ gap: 10, padding: 12, borderRadius: 14, backgroundColor: SC.amberSoft }} testID="sent-arrival-passed">
                            <Clock size={18} color={SC.amberText} style={{ marginTop: 2 }} />
                            <Text className="font-outfit-semibold flex-1" style={{ fontSize: 14, lineHeight: 20, color: SC.amberText }}>{t('scheduledProvider.sent.arrivalPassed')}</Text>
                        </View>
                    ) : null}

                    {/* The quote: each line with its icon, name over amount, then the total in its own block. */}
                    {/* The title sits above the card, like "Request details" below. */}
                    <View className="flex-row items-center" style={{ gap: 8, marginTop: 6 }}>
                        <Text className="font-outfit-bold flex-1" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted }}>{t('scheduledProvider.sent.yourQuote').toUpperCase()}</Text>
                        {sentItems.length > 0 ? (
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: SC.muted }}>
                                {t('scheduledProvider.sent.servicesCount', { quoted: sentItems.filter((i) => i.quoted && i.name !== 'Travel fee' && i.name !== 'Parts').length, total: sentItems.filter((i) => i.name !== 'Travel fee' && i.name !== 'Parts').length })}
                            </Text>
                        ) : null}
                    </View>
                    <View style={{ ...CARD_STYLE, overflow: 'hidden', marginTop: -6 }}>
                        {sentItems.map((item, i) => (
                            <View key={item.name} className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: SC.borderSoft }}>
                                <IconBox icon={item.name === 'Travel fee' ? Car : Wrench} size={36} />
                                <View className="flex-1" style={{ minWidth: 0 }}>
                                    <Text className="font-outfit-medium" style={{ fontSize: 14, lineHeight: 19, color: SC.muted }}>{item.name === 'Travel fee' ? t('scheduledProvider.sent.travel') : item.name === 'Parts' ? t('scheduledProvider.quote.partsPrice') : item.name}</Text>
                                    <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: item.quoted ? SC.text : SC.muted }}>
                                        {item.quoted ? money(item.total ?? 0) : t('scheduledProvider.sent.notQuoted')}
                                    </Text>
                                </View>
                            </View>
                        ))}
                        {/* The total: a firmer rule above it, like the sum line of a receipt, then the same row as the others with a dark label. */}
                        <View style={{ marginHorizontal: 16, height: 2, borderRadius: 1, backgroundColor: '#C9D2E3' }} />
                        <View className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 }}>
                            <IconBox icon={DollarSign} size={36} />
                            <View className="flex-1" style={{ minWidth: 0 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 14, lineHeight: 19, color: SC.text }}>{t('scheduledProvider.sent.total')}</Text>
                                <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: SC.blueDark }}>{money(sentPrice)}</Text>
                            </View>
                        </View>
                    </View>

                    {/* The rest of what was sent, in its own card: arrival, warranty and the message. */}
                    {mine?.proposedStart || warrantyId || sent.message ? (
                    <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                        {mine?.proposedStart ? <SummaryRow icon={Calendar} label={t('scheduledProvider.sentRows.arrival')} value={slotOf(mine.proposedStart)} /> : null}
                        {warrantyId ? <SummaryRow icon={ShieldCheck} label={t('scheduledProvider.sentRows.warranty')} value={t(`scheduledProvider.warranties.${warrantyId}`)} last={!sent.message} /> : null}
                        {sent.message ? (
                            <View className="flex-row" style={{ margin: 12, marginTop: 0, padding: 12, borderRadius: 12, backgroundColor: SC.blueSofter, gap: 10 }}>
                                <IconBox icon={MessageSquare} size={30} />
                                <View className="flex-1">
                                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1, color: SC.muted }}>{t('scheduledProvider.sent.yourMessage')}</Text>
                                    <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: SC.text, marginTop: 4 }}>{sent.message}</Text>
                                </View>
                            </View>
                        ) : null}
                    </View>
                    ) : null}

                    {/* All of the request, as it was in the details: this is what the quote is for. */}
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted, marginTop: 6 }}>{t('scheduledProvider.sent.requestDetails').toUpperCase()}</Text>
                    {requestDetails}
                    {/* A small red link, not a button, above the ID. */}
                    <TouchableOpacity onPress={() => setView('decline')} accessibilityRole="button" hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }} className="self-center flex-row items-center" style={{ gap: 6, paddingVertical: 8, marginBottom: 8 }} testID="sent-cancel-quote">
                        <X size={14} color="#DC2626" />
                        <Text className="font-outfit-semibold" style={{ fontSize: 14, color: '#DC2626' }}>{t('scheduledProvider.sent.cancelQuote')}</Text>
                    </TouchableOpacity>
                    <Text className="font-outfit-regular text-center" style={{ fontSize: 13, lineHeight: 19, color: SC.mutedLight }}>{t('scheduledProvider.id', { id: refLabel(request.refCode, request.id) })}</Text>
                </ScrollView>
            </View>
        );
    }
    if (view === 'decline') {
        const quoted = mine?.status === 'submitted';
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32, gap: 14 }}>
                    <StepHead eyebrow={t(quoted ? 'scheduledProvider.decline.quoteEyebrow' : 'scheduledProvider.decline.eyebrow')} title={t(quoted ? 'scheduledProvider.decline.quoteTitle' : 'scheduledProvider.decline.title')} sub={t('scheduledProvider.decline.sub')} />
                    <View style={{ ...CARD_STYLE, overflow: 'hidden' }} accessibilityRole="radiogroup">
                        {DECLINE_REASONS.map((r, i) => (
                            <TouchableOpacity key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: reason === r }} className="flex-row items-center" style={{ padding: 16, gap: 12, borderBottomWidth: i < DECLINE_REASONS.length - 1 ? 1 : 0, borderBottomColor: SC.borderSoft, backgroundColor: reason === r ? SC.blueSofter : '#FFFFFF' }}>
                                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: reason === r ? 6 : 1.5, borderColor: reason === r ? SC.blue : BORDER, backgroundColor: '#FFFFFF' }} />
                                <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.text }}>{t(`scheduledProvider.decline.reasons.${r}`)}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>
                <ActionBar>
                    <Primary label={t(quoted ? 'scheduledProvider.decline.quoteAction' : 'scheduledProvider.decline.action')} disabled={!reason} onPress={async () => { await declineRequest(request.id); setView('declined'); }} />
                    {/* Cancelling a sent quote has one button; the way back is the arrow in the header. */}
                    {quoted ? null : <Ghost label={t('scheduledProvider.decline.cancel')} onPress={() => setView('details')} />}
                </ActionBar>
            </View>
        );
    }

    // ───────────── 2 · Build the quote ─────────────
    if (view === 'quote' || view === 'review') {
        // The "$" and the number are one line in one field: same font, same height, nothing floating over the input.
        const money2 = (value: string, onChange: (v: string) => void, label: string) => (
            <View className="flex-row items-center" style={{ height: 50, borderRadius: 12, borderWidth: 1.5, borderColor: BORDER, paddingHorizontal: 14, backgroundColor: '#FFFFFF', gap: 6 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 18, color: SC.muted }}>$</Text>
                <TextInput
                    accessibilityLabel={label}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={SC.mutedLight}
                    value={value}
                    onChangeText={(v) => onChange(cleanAmount(v))}
                    onBlur={() => onChange(value === '' || value === '.' ? '' : amountOf(value).toFixed(2))}
                    className="font-outfit-bold"
                    style={{ flex: 1, height: 50, padding: 0, fontSize: 18, color: SC.text }}
                />
            </View>
        );
        const slotDay = q.day ? dayLabel(q.day) : '—';
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <Steps step={view === 'quote' ? 1 : 2} labels={[t('scheduledProvider.quote.stepPrice'), t('scheduledProvider.quote.stepReview')]} />
                <View className="flex-1">
                    {view === 'quote' ? (
                        // Makes room for the keyboard and brings the field being typed in to the top, so what is under it can be reached.
                        <KeyboardAwareScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, gap: 14 }}>
                            <StepHead eyebrow={t('scheduledProvider.quote.eyebrow1')} title={t('scheduledProvider.quote.title')} sub={t('scheduledProvider.quote.sub')} />

                            {/* What the quote is for, in one slim block: the vehicle, and the kind of request with its ID. The services are not repeated here: they are the list right below. */}
                            <View className="flex-row items-center" style={{ ...CARD_STYLE, padding: 14, gap: 12 }}>
                                <IconBox icon={Car} size={44} />
                                <View className="flex-1" style={{ minWidth: 0 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: SC.text }} numberOfLines={2}>{vehicle}</Text>
                                    {request.vehicle?.vin ? <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: SC.mutedLight }} numberOfLines={1}>{`VIN ${request.vehicle.vin}`}</Text> : null}
                                    <View className="flex-row items-center self-start" style={{ gap: 5, marginTop: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: SC.blueSoft }}>
                                        <Calendar size={13} color={SC.blue} />
                                        <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.blue }}>{`${t('scheduledProvider.scheduledAssistance')} · ${refLabel(request.refCode, request.id)}`}</Text>
                                    </View>
                                </View>
                            </View>

                            {/* The part that matters, as one card: a header band with how far along the pricing is, then a row per service with its switch and its price. */}
                            <View style={{ ...CARD_STYLE, overflow: 'hidden', borderColor: '#BFD3F5', borderWidth: 1.5 }}>
                                <View style={{ padding: 14, backgroundColor: SC.blueSoft, gap: 4 }}>
                                    <View className="flex-row items-center justify-between" style={{ gap: 10 }}>
                                        <Text className="font-outfit-bold" style={{ fontSize: 13, letterSpacing: 1.2, color: SC.blue }}>{t('scheduledProvider.quote.servicesPrices')}</Text>
                                        {q.lines.some((l) => l.on) ? (
                                            <View className="flex-row items-center" style={{ gap: 5, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: totals.priced.length >= q.lines.filter((l) => l.on).length ? '#E7F8F1' : '#FFFFFF' }} testID="priced-progress">
                                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: totals.priced.length >= q.lines.filter((l) => l.on).length ? '#0E8A5F' : SC.blue }}>{t('scheduledProvider.quote.pricedCount', { done: totals.priced.length, total: q.lines.filter((l) => l.on).length })}</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: SC.muted }}>{t('scheduledProvider.quote.servicesHint')}</Text>
                                </View>
                                {problem ? <View style={{ paddingHorizontal: 12, paddingTop: 12 }}><Note tone="amber">{t(`scheduledProvider.quote.problems.${problem}`)}</Note></View> : null}
                                {q.lines.map((l, i) => (
                                    <View key={`${l.name}-${i}`} style={{ padding: 14, borderTopWidth: i === 0 && !problem ? 0 : 1, borderTopColor: SC.borderSoft }}>
                                        <View className="flex-row items-center" style={{ gap: 12 }}>
                                            <View className="flex-1" style={{ gap: 5 }}>
                                                <Text className="font-outfit-bold" style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: l.on ? SC.text : SC.muted }}>{l.name}</Text>
                                                <View className="self-start" style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: l.on ? '#E7F8F1' : '#EBEEF4' }}>
                                                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: l.on ? '#0E8A5F' : SC.muted }}>{l.on ? t('scheduledProvider.quote.canDo') : t('scheduledProvider.quote.cantDo')}</Text>
                                                </View>
                                            </View>
                                            <Switch on={l.on} label={t('scheduledProvider.quote.quoteService', { name: l.name })} onChange={(on) => setLine(i, { on })} />
                                        </View>
                                        {notes.serviceNotes[l.name] ? (
                                            <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: SC.muted, marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: SC.blueSofter }}>{t('scheduledProvider.customerNote', { note: notes.serviceNotes[l.name] })}</Text>
                                        ) : null}
                                        {l.on ? <View style={{ marginTop: 12 }}>{money2(l.price, (price) => setLine(i, { price }), t('scheduledProvider.quote.priceOf', { name: l.name }))}</View> : null}
                                    </View>
                                ))}
                            </View>

                            {totals.notIncluded.length > 0 && totals.priced.length > 0 ? (
                                <Note tone="amber"><Text className="font-outfit-bold">{t('scheduledProvider.quote.partialTitle')} </Text>{t('scheduledProvider.quote.partialBody', { list: totals.notIncluded.join(', ') })}</Note>
                            ) : null}

                            {/* Parts, one choice: inside the prices, charged on their own (then the amount) or supplied by the customer. */}
                            <View style={{ ...CARD_STYLE, padding: 14, gap: 10 }}>
                                <View>
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.text }}>{t('scheduledProvider.quote.partsTitle')}</Text>
                                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted, marginTop: 2 }}>{t('scheduledProvider.quote.partsHint')}</Text>
                                </View>
                                <View style={{ gap: 10 }} accessibilityRole="radiogroup">
                                    {(['included', 'separate', 'customer'] as const).map((mode) => {
                                        const current = q.partsMode ?? null;
                                        const on = current === mode;
                                        if (!partsOpen && !on) return null;
                                        return (
                                            <TouchableOpacity
                                                key={mode}
                                                onPress={() => {
                                                    // Tapping the one that is left opens the list again; tapping another picks it and folds the list.
                                                    if (!partsOpen && on) { setPartsOpen(true); return; }
                                                    patch({ partsMode: mode, partsIncluded: mode === 'included', partsPrice: mode === 'separate' ? q.partsPrice : '' });
                                                    setPartsOpen(false);
                                                }}
                                                activeOpacity={0.8}
                                                accessibilityRole="radio"
                                                accessibilityState={{ selected: on }}
                                                className="flex-row items-center"
                                                style={{ gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: on ? SC.blue : SC.border, backgroundColor: on ? SC.blueSofter : '#FFFFFF' }}
                                            >
                                                <View className="items-center justify-center" style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? SC.blue : '#B8C2D8' }}>
                                                    {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: SC.blue }} /> : null}
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: SC.text }}>{t(`scheduledProvider.quote.partsMode.${mode}`)}</Text>
                                                    <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: SC.muted, marginTop: 1 }}>{t(`scheduledProvider.quote.partsModeHint.${mode}`)}</Text>
                                                </View>
                                                {!partsOpen && on ? <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.blue }}>{t('scheduledProvider.quote.partsChange')}</Text> : null}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                                {q.partsMode === 'separate' ? (
                                    <View>
                                        <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted }}>{t('scheduledProvider.quote.partsPriceHint')}</Text>
                                        <View style={{ marginTop: 8 }}>{money2(q.partsPrice ?? '', (partsPrice) => patch({ partsPrice }), t('scheduledProvider.quote.partsPrice'))}</View>
                                    </View>
                                ) : null}
                            </View>

                            {/* The total of everything priced above, closing that part. */}
                            <View className="flex-row items-center justify-between" style={{ ...CARD_STYLE, paddingVertical: 16, paddingHorizontal: 18, backgroundColor: SC.blueSoft, borderColor: SC.blueSoft }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: SC.text }}>{t('scheduledProvider.sent.yourQuote')}</Text>
                                <Text className="font-outfit-bold" style={{ fontSize: 28, lineHeight: 34, letterSpacing: -0.7, color: SC.blue }}>{money(totals.total)}</Text>
                            </View>

                            <SectionLabel>{t('scheduledProvider.quote.arriveTitle')}</SectionLabel>
                            <View style={{ ...CARD_STYLE, padding: 14 }}>
                                <View style={{ marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: SC.blueSofter, gap: 8 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.8, color: SC.muted }}>{t('scheduledProvider.quote.customerAvailable')}</Text>
                                    <View className="flex-row items-center" style={{ gap: 10 }}>
                                        <IconBox icon={Calendar} size={30} />
                                        <Text className="font-outfit-bold flex-1" style={{ fontSize: 15, color: SC.text }}>{whenLabel || '—'}</Text>
                                    </View>
                                    {notes.window || notes.startTime ? (
                                        <View className="flex-row items-center" style={{ gap: 10 }}>
                                            <IconBox icon={Clock} size={30} />
                                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: SC.text }}>{notes.window || t('scheduledProvider.startingAt', { time: notes.startTime })}</Text>
                                        </View>
                                    ) : null}
                                </View>
                                <Text className="font-outfit-bold" style={{ fontSize: 15, color: SC.text }}>{t('scheduledProvider.quote.setArrival')}</Text>
                                <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 19, color: SC.muted, marginTop: 3, marginBottom: 14 }}>{t('scheduledProvider.quote.setArrivalHint')}</Text>
                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.muted, marginBottom: 8 }}>{t('scheduledProvider.quote.day')}</Text>
                                <Chips>{days.map((d) => <ChipBtn key={d} on={q.day === d} disabled={!times.some((m) => slotAhead(d, m))} onPress={() => patch({ day: d })}>{dayLabel(d)}</ChipBtn>)}</Chips>
                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.muted, marginTop: 14, marginBottom: 8 }}>{t('scheduledProvider.quote.arrivalTime')}</Text>
                                <Chips>{times.map((m) => <ChipBtn key={m} on={q.time === m} disabled={!!q.day && !slotAhead(q.day, m)} onPress={() => patch({ time: m })}>{formatMinutes(m)}</ChipBtn>)}</Chips>
                                {!notes.window ? <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 19, color: SC.muted, marginTop: 8 }}>{t('scheduledProvider.quote.noWindowHint')}</Text> : null}
                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.muted, marginTop: 14, marginBottom: 8 }}>{t('scheduledProvider.quote.duration')}</Text>
                                <Chips>{DURATIONS.map((d) => <ChipBtn key={d.id} on={q.durationId === d.id} onPress={() => patch({ durationId: d.id })}>{d.label}</ChipBtn>)}</Chips>
                            </View>

                            <SectionLabel>{t('scheduledProvider.quote.warrantyTitle')}</SectionLabel>
                            <View style={{ ...CARD_STYLE, padding: 14 }}>
                                <Chips>{WARRANTIES.map((w) => <ChipBtn key={w.id} on={q.warrantyId === w.id} onPress={() => patch({ warrantyId: w.id })}>{t(`scheduledProvider.warranties.${w.id}`)}</ChipBtn>)}</Chips>
                            </View>

                            <SectionLabel>{t('scheduledProvider.quote.messageTitle')} <Text className="font-outfit-regular" style={{ letterSpacing: 0 }}>{t('scheduledProvider.optional')}</Text></SectionLabel>
                            <View style={{ ...CARD_STYLE, padding: 14 }}>
                                <TextField multiline value={q.message} onChangeText={(message) => patch({ message })} placeholder={t('scheduledProvider.quote.messagePlaceholder')} maxLength={300} />
                                <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.mutedLight, textAlign: 'right', marginTop: 4 }}>{q.message.length}/300</Text>
                            </View>
                            <Note>{t('scheduledProvider.quote.protect')}</Note>
                        </KeyboardAwareScrollView>
                    ) : (
                        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 18, gap: 14 }}>
                            <StepHead eyebrow={t('scheduledProvider.review.eyebrow')} title={t('scheduledProvider.review.title')} sub={t('scheduledProvider.review.sub')} />
                            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                                <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: SC.borderSoft }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted }}>{t('scheduledProvider.services')}</Text>
                                    <TouchableOpacity onPress={() => setView('quote')} accessibilityRole="button"><Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.blue }}>{t('scheduledProvider.review.edit')}</Text></TouchableOpacity>
                                </View>
                                {q.lines.map((l) => (
                                    <ReviewLine key={l.name} label={l.name} value={l.on ? money(amountOf(l.price)) : t('scheduledProvider.review.notIncluded')} dim={!l.on} />
                                ))}
                                {totals.parts > 0 ? <ReviewLine icon={Wrench} label={t('scheduledProvider.quote.partsPrice')} value={money(totals.parts)} /> : null}
                                {/* The total on its own band, apart from the lines above: the label, and the amount big and in colour. */}
                                <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 18, paddingVertical: 18, backgroundColor: SC.blueSoft }}>
                                    <Text className="font-outfit-bold uppercase" style={{ fontSize: 14, letterSpacing: 1.2, color: SC.text }}>{t('scheduledProvider.sent.total')}</Text>
                                    <Text className="font-outfit-bold" style={{ fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: SC.blue }}>{money(totals.total)}</Text>
                                </View>
                            </View>
                            <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 17, color: SC.muted, paddingHorizontal: 4, marginTop: -6 }}>{t('scheduledProvider.review.feesNote')}</Text>
                            {totals.notIncluded.length > 0 ? <Note tone="amber"><Text className="font-outfit-bold">{t('scheduledProvider.quote.partialTitle')} </Text>{t('scheduledProvider.review.partialBody', { list: totals.notIncluded.join(', ') })}</Note> : null}
                            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                                <SummaryRow icon={Calendar} label={t('scheduledProvider.review.arrival')} value={`${slotDay} · ${q.time !== null ? formatMinutes(q.time) : '—'}`} />
                                <SummaryRow icon={Clock} label={t('scheduledProvider.review.duration')} value={DURATIONS.find((d) => d.id === q.durationId)?.label ?? ''} />
                                <SummaryRow icon={ShieldCheck} label={t('scheduledProvider.review.warranty')} value={t(`scheduledProvider.warranties.${q.warrantyId}`)} last={totals.parts > 0} />
                                {/* With a price the amount is already in the lines above; this row is for when parts have none: included, or supplied by the customer. */}
                                {totals.parts > 0 ? null : <SummaryRow icon={Wrench} label={t('scheduledProvider.review.parts')} value={q.partsIncluded ? t('scheduledProvider.review.partsIn') : t('scheduledProvider.review.partsCustomer')} last />}
                            </View>
                            {q.message.trim() ? (
                                <View style={{ ...CARD_STYLE, padding: 14 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted }}>{t('scheduledProvider.review.yourMessage')}</Text>
                                    <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 21, color: SC.text, marginTop: 6 }}>{q.message.trim()}</Text>
                                </View>
                            ) : null}
                            <TouchableOpacity onPress={() => setConfirmed(!confirmed)} accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }} activeOpacity={0.8} className="flex-row items-start" style={{ ...CARD_STYLE, padding: 14, gap: 12 }}>
                                <View className="items-center justify-center" style={{ width: 20, height: 20, borderRadius: 6, marginTop: 1, borderWidth: 2, borderColor: confirmed ? SC.blue : BORDER, backgroundColor: confirmed ? SC.blue : '#FFFFFF' }}>
                                    {confirmed ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                                </View>
                                <Text className="font-outfit-semibold flex-1" style={{ fontSize: 13, lineHeight: 19, color: SC.text }}>{t('scheduledProvider.review.confirm')}</Text>
                            </TouchableOpacity>
                            {notice ? <Note tone="amber">{notice}</Note> : null}
                        </ScrollView>
                    )}
                </View>
                {view === 'quote' ? (keyboardOpen ? null : (
                    <View style={{ ...FLOATING_FOOTER }}>
                        <Primary label={t('scheduledProvider.quote.reviewCta')} disabled={!!problem} onPress={() => setView('review')} />
                    </View>
                )) : (
                    <ActionBar>
                        <Primary label={busy ? t('scheduledProvider.review.sending') : t('scheduledProvider.review.send')} disabled={!confirmed || busy} onPress={send} />
                    </ActionBar>
                )}
            </View>
        );
    }

    // ───────────── 1 · Request details ─────────────
    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }}>
            {header}
            <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32, gap: 14 }}>
                <StepHead eyebrow={t('scheduledProvider.eyebrow')} title={t('scheduledProvider.details.title')} sub={t('scheduledProvider.details.sub')} />

                <View style={{ ...CARD_STYLE, padding: 14 }} className="flex-row items-center">
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: SC.blueSoft, marginRight: 12 }}><Calendar size={22} color={SC.blue} /></View>
                    <View className="flex-1">
                        <View className="flex-row items-center flex-wrap" style={{ gap: 7 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: SC.text }}>{t('scheduledProvider.scheduledAssistance')}</Text>
                            <Pill bg={SC.blueSoft} fg={SC.blue}>{notes.mode === 'workshop' ? t('scheduledProvider.atShop') : t('scheduledProvider.atClient')}</Pill>
                        </View>
                    </View>
                    {hoursLeft !== null ? <Pill bg="#F1F4FA" fg={SC.muted} icon={<Clock size={12} color={SC.muted} />}>{t('scheduledProvider.hoursLeft', { count: hoursLeft })}</Pill> : null}
                </View>

                {requestDetails}
                <Ghost label={t('scheduledProvider.decline.cta')} onPress={() => setView('decline')} />
                <Text className="font-outfit-regular text-center" style={{ fontSize: 13, lineHeight: 19, color: SC.mutedLight }}>{t('scheduledProvider.id', { id: refLabel(request.refCode, request.id) })}</Text>
            </ScrollView>
            <ActionBar>
                <Primary label={t('scheduledProvider.sendQuoteCta')} onPress={() => setView('quote')} />
            </ActionBar>
        </View>
    );
}

/** Digits and one dot with at most two decimals. */
function cleanAmount(v: string): string {
    const t = v.replace(/[^0-9.]/g, '');
    const i = t.indexOf('.');
    return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '').slice(0, 2);
}

// ───────────── Pieces, as in the design ─────────────

function Steps({ step, labels }: { step: number; labels: string[] }) {
    return (
        <View className="flex-row" style={{ paddingHorizontal: 16, paddingTop: 32, gap: 6 }} accessibilityLabel={labels.join(' / ')}>
            {labels.map((l, i) => {
                const on = i === step - 1;
                const done = i < step - 1;
                return (
                    <View key={l} className="flex-1 flex-row items-center justify-center" style={{ gap: 6, paddingVertical: 9, borderRadius: 100, backgroundColor: on ? SC.blueSoft : 'transparent' }}>
                        {done ? <Check size={12} color={SC.blue} strokeWidth={3} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? SC.blue : '#DCE3F0' }} />}
                        <Text className="font-outfit-bold" style={{ fontSize: 13, color: on ? SC.blue : done ? SC.blueDark : SC.mutedLight }}>{l}</Text>
                    </View>
                );
            })}
        </View>
    );
}

function IconBox({ icon: Icon, size, white }: { icon: LucideIcon; size: number; white?: boolean }) {
    return (
        <View className="items-center justify-center" style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: white ? '#FFFFFF' : SC.blueSoft }}>
            <Icon size={size * 0.5} color={SC.blue} />
        </View>
    );
}

function SummaryRow({ icon, label, value, sub, last }: { icon: LucideIcon; label: string; value: string; sub?: string; last?: boolean }) {
    return (
        <View className="flex-row" style={{ padding: 16, paddingVertical: 13, gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: SC.borderSoft }}>
            <IconBox icon={icon} size={36} />
            <View className="flex-1">
                <Text className="font-outfit-semibold" style={{ fontSize: 13, color: SC.muted, marginBottom: 2 }}>{label}</Text>
                <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, letterSpacing: -0.2, color: SC.text }}>{value}</Text>
                {sub ? <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 17, color: SC.mutedLight, marginTop: 3 }}>{sub}</Text> : null}
            </View>
        </View>
    );
}

function ReviewLine({ label, value, dim, icon = Wrench }: { label: string; value: string; dim?: boolean; icon?: LucideIcon }) {
    // One column, like the sent quote: the service's name over its amount.
    return (
        <View className="flex-row items-center" style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: SC.borderSoft }}>
            <IconBox icon={icon} size={36} />
            <View className="flex-1" style={{ minWidth: 0 }}>
                <Text className="font-outfit-medium" style={{ fontSize: 14, lineHeight: 19, color: SC.muted }}>{label}</Text>
                <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: dim ? SC.muted : SC.text }}>{value}</Text>
            </View>
        </View>
    );
}

function Pill({ children, bg, fg, icon }: { children: ReactNode; bg: string; fg: string; icon?: ReactNode }) {
    return (
        <View className="flex-row items-center" style={{ gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 100, backgroundColor: bg }}>
            {icon}
            <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.4, color: fg }}>{children}</Text>
        </View>
    );
}

function SectionLabel({ children }: { children: ReactNode }) {
    return <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: SC.muted, paddingHorizontal: 4 }}>{children}</Text>;
}

function Chips({ children }: { children: ReactNode }) {
    return <View className="flex-row flex-wrap" style={{ gap: 8 }}>{children}</View>;
}

function ChipBtn({ on, onPress, children, disabled }: { on: boolean; onPress: () => void; children: ReactNode; disabled?: boolean }) {
    return (
        <TouchableOpacity onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: on, disabled }} activeOpacity={0.8} style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 100, backgroundColor: on && !disabled ? SC.blue : '#FFFFFF', borderWidth: on && !disabled ? 0 : 1.5, borderColor: BORDER, opacity: disabled ? 0.4 : 1 }}>
            <Text className="font-outfit-bold" style={{ fontSize: 13, color: on && !disabled ? '#FFFFFF' : SC.text }}>{children}</Text>
        </TouchableOpacity>
    );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
    return (
        <TouchableOpacity onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} activeOpacity={0.8} style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: on ? SC.blue : '#D5DBE8' }}>
            <View style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }} />
        </TouchableOpacity>
    );
}

function ActionBar({ children }: { children: ReactNode }) {
    return <View style={{ ...FLOATING_FOOTER, gap: 10 }}>{children}</View>;
}

function Primary({ label, onPress, disabled, tone }: { label: string; onPress: () => void; disabled?: boolean; tone?: 'green' }) {
    return (
        <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.85} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={{ alignItems: 'center', justifyContent: 'center', minHeight: 56, paddingHorizontal: 16, borderRadius: 14, backgroundColor: disabled ? '#DCE7FA' : tone === 'green' ? SC.green : SC.blue }}>
            <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: '#FFFFFF' }}>{label}</Text>
        </TouchableOpacity>
    );
}

function Ghost({ label, onPress, outlined }: { label: string; onPress: () => void; outlined?: boolean }) {
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" style={{ alignItems: 'center', justifyContent: 'center', minHeight: 56, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#E6EAF2' }}>
            <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: '#4A5470' }}>{label}</Text>
        </TouchableOpacity>
    );
}

function KV({ rows }: { rows: [string, string][] }) {
    return (
        <View style={{ ...CARD_STYLE, alignSelf: 'stretch', overflow: 'hidden' }}>
            {rows.map(([k, v], i) => (
                <View key={k} className="flex-row" style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 12, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: SC.borderSoft }}>
                    <View className="flex-1">
                        <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 17, color: SC.muted }}>{k}</Text>
                        <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: SC.text, marginTop: 1 }}>{v}</Text>
                    </View>
                </View>
            ))}
        </View>
    );
}

function Outcome({ icon: Icon, tone = 'blue', title, sub, children, footer }: { icon: LucideIcon; tone?: 'blue' | 'green' | 'amber'; title: string; sub: string; children?: ReactNode; footer?: ReactNode }) {
    const c = { blue: [SC.blueSoft, SC.blue], green: [SC.greenSoft, SC.greenText], amber: [SC.amberSoft, SC.amberText] }[tone];
    return (
        <View className="flex-1">
            {/* Centered in the space above the footer, so a short message does not hang from the top. */}
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32, alignItems: 'center', gap: 16 }}>
                <View className="items-center justify-center" style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c[0] }}><Icon size={34} color={c[1]} /></View>
                <View>
                    <Text className="font-outfit-bold text-center" style={{ fontSize: 24, letterSpacing: -0.6, lineHeight: 29, color: SC.text }}>{title}</Text>
                    <Text className="font-outfit-regular text-center" style={{ fontSize: 14, lineHeight: 20, color: SC.muted, marginTop: 8 }}>{sub}</Text>
                </View>
                {children}
            </ScrollView>
            {footer ? <View style={FLOATING_FOOTER}>{footer}</View> : null}
        </View>
    );
}
