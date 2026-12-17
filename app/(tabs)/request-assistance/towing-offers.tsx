import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarDays, Clock, CreditCard, KeyRound, Lock, ShieldCheck, Star } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { CARD_STYLE, Footer, Note, SC, StepHead, WizardHeader } from '@/components/scheduled/ui';
import { WaitingHub, type HubRow } from '@/components/scheduled/WaitingHub';
import { ChangeBadge } from '@/components/ui/ChangeBadge';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { useSocket } from '@/context/SocketContext';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { AssistanceRequest, MarketplaceOffer } from '@/lib/dao/interfaces';
import { apiErrorCode, RETURN_TO_BACK } from '@/lib/payments/cardRequired';
import { usePaymentChoice } from '@/lib/payments/usePaymentChoice';
import { refLabel } from '@/lib/refCode';
import { offerErrorAction } from '@/lib/scheduled/offers';
import { parseTowingDetails } from '@/lib/towing/draft';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';
import { canSelectTow, distanceTerms, etaText, money, openOffersByTotal, providerReputation, quoteKind, totalOf, towValue } from '@/lib/towing/offers';
import { appAlert } from '@/lib/ui/appAlert';
import { TYPE } from '@/lib/ui/type';

/**
 * A new quote arrives as an `offer_created` event, and the quotes are read again then. Events are not resent when the socket was down, so they
 * are also read when it reconnects, and slowly (a backup) while this screen is on.
 */
const BACKUP_POLL_MS = 30000;

/** The services quoted by offers: each has its own words (`<service>.offers.*`) and its own icon, and nothing else differs. */
export type OfferService = 'towing' | 'locksmith';

/**
 * Towing or locksmith, vehicle owner: the quotes of the providers as they arrive, one to pick, and the payment authorization.
 * The price shown is only the `customerTotal` the backend calculated; a quote without one cannot be picked.
 */
export function ProviderOffersScreen({ service }: { service: OfferService }) {
    const ns = service;
    const { t, i18n } = useTranslation();
    const router = useRouter();
    const { requestId } = useLocalSearchParams<{ requestId: string }>();

    const [request, setRequest] = useState<AssistanceRequest | null>(null);
    const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [chosenId, setChosenId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const [cardModal, setCardModal] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    // The waiting hub is the landing view (like the scheduled request); the list of quotes opens from it.
    const [view, setView] = useState<'hub' | 'list'>('hub');
    const { lastMessage, isConnected } = useSocket();

    const load = useCallback(async () => {
        if (!requestId) return;
        try {
            const [req, list] = await Promise.all([assistanceDAO.getById(requestId), assistanceDAO.getOffers(requestId)]);
            setRequest(req);
            setOffers(list);
            setFailed(false);
        } catch (error) {
            console.error('Failed to load the towing quotes:', error);
            setFailed(true);
        } finally {
            setLoading(false);
            setNow(new Date());
        }
    }, [requestId]);

    useFocusEffect(
        useCallback(() => {
            load();
            const id = setInterval(load, BACKUP_POLL_MS);
            return () => clearInterval(id);
        }, [load]),
    );

    // Live: a provider answered or the request changed.
    useEffect(() => {
        if (lastMessage?.type !== 'assistance_update' || !requestId) return;
        const payload = lastMessage.payload;
        if (payload?.id === requestId || payload?.requestId === requestId) load();
    }, [lastMessage, requestId, load]);

    // A provider quoted: only ids come, so the quotes are read again.
    useEffect(() => {
        if (lastMessage?.type !== 'offer_created' || !requestId) return;
        const payload = lastMessage.payload;
        if (payload?.id === requestId || payload?.requestId === requestId || payload?.assistanceId === requestId) load();
    }, [lastMessage, requestId, load]);

    // Quotes that arrived while the socket was down are not resent: read them when it is back.
    const wasConnected = useRef(isConnected);
    useEffect(() => {
        if (isConnected && !wasConnected.current) load();
        wasConnected.current = isConnected;
    }, [isConnected, load]);

    // A provider was chosen (here or elsewhere): the tow continues as an appointment.
    useEffect(() => {
        if (request?.status === 'accepted' && requestId) router.replace(`/(tabs)/appointments/${requestId}` as never);
    }, [request?.status, requestId, router]);

    const sorted = useMemo(() => openOffersByTotal(offers), [offers]);
    const chosen = useMemo(() => offers.find((o) => o.id === chosenId) ?? null, [offers, chosenId]);
    const chosenTotal = chosen ? totalOf(chosen) : null;
    const payment = usePaymentChoice(chosenTotal);
    const cancelled = request?.status === 'cancelled' || request?.status === 'canceled';

    const back = () => {
        if (chosenId) setChosenId(null);
        else if (view === 'list' && !cancelled) setView('hub');
        else if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/dashboard');
    };

    const cancelRequest = () => {
        if (!requestId) return;
        appAlert(t(`${ns}.offers.cancelTitle`), t(`${ns}.offers.cancelMessage`), [
            { text: t(`${ns}.offers.cancelKeep`), style: 'cancel' },
            {
                text: t(`${ns}.offers.cancelConfirm`),
                style: 'destructive',
                onPress: async () => {
                    try {
                        await assistanceDAO.updateStatus(requestId, '', 'cancelled');
                        router.replace('/(tabs)/dashboard');
                    } catch (error) {
                        console.error('Failed to cancel the towing request:', error);
                        appAlert(t(`${ns}.offers.errors.generic`));
                    }
                },
            },
        ]);
    };

    const confirmSelect = async () => {
        if (!requestId || !chosen || !chosen.customerTotal || chosenTotal === null || busy) return;
        setBusy(true);
        setNotice(null);
        try {
            if (payment.selectedId && payment.selectedId !== request?.paymentMethodId) {
                await assistanceDAO.setPaymentMethod(requestId, payment.selectedId);
            }
            await assistanceDAO.selectOffer(requestId, chosen.id, chosen.customerTotal.amount);
            router.replace(`/(tabs)/appointments/${requestId}` as never);
        } catch (error) {
            const code = apiErrorCode(error);
            const action = offerErrorAction(code);
            if (action === 'card') setCardModal(true);
            else if (action === 'reload') {
                await load();
                setNotice(t(`${ns}.offers.errors.priceChanged`));
            } else if (action === 'list') {
                await load();
                setChosenId(null);
                setNotice(t(`${ns}.offers.errors.gone`));
            } else if (action === 'funds') setNotice(t(`${ns}.offers.errors.funds`));
            else setNotice(t(`${ns}.offers.errors.generic`));
        } finally {
            setBusy(false);
        }
    };

    const header = <WizardHeader title={view === 'list' && !cancelled ? t(`${ns}.offers.compareTitle`) : t(`${ns}.offers.title`)} onBack={back} />;

    if (loading) {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <View className="flex-1" style={{ padding: 20 }}><SkeletonCards count={3} /></View>
            </View>
        );
    }

    if (failed && !request) {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <View className="flex-1 items-center justify-center px-8" style={{ gap: 12 }}>
                    <Text className="font-outfit-regular text-center" style={{ color: SC.muted }}>{t(`${ns}.offers.errors.load`)}</Text>
                    <TouchableOpacity onPress={load}><Text className="font-outfit-bold" style={{ color: SC.blue }}>{t(`${ns}.offers.retry`)}</Text></TouchableOpacity>
                </View>
            </View>
        );
    }

    // ── The quote picked: what is paid and with what ──
    if (chosen && chosenTotal !== null && chosen.customerTotal) {
        const ct = chosen.customerTotal;
        const terms = distanceTerms(chosen);
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                <ConfirmationModal
                    visible={cardModal}
                    title={t('requestAssistance.cardRequired.title')}
                    message={t('requestAssistance.cardRequired.message')}
                    icon={CreditCard}
                    iconColor="#0047AB"
                    confirmText={t('requestAssistance.cardRequired.confirm')}
                    cancelText={t('requestAssistance.cardRequired.cancel')}
                    onConfirm={() => {
                        setCardModal(false);
                        router.push({ pathname: '/payment-cards', params: { returnTo: RETURN_TO_BACK } });
                    }}
                    onClose={() => setCardModal(false)}
                />
                <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingTop: 32, gap: 16 }}>
                    <StepHead eyebrow={t(`${ns}.offers.pay.eyebrow`)} title={t(`${ns}.offers.pay.title`)} sub={t(`${ns}.offers.pay.sub`)} />
                    <View style={{ ...CARD_STYLE, padding: 16, gap: 10 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }}>{chosen.providerName || t(`${ns}.offers.provider`)}</Text>
                        {etaText(chosen) ? <Row label={t(`${ns}.offers.eta`)} value={etaText(chosen) as string} /> : null}
                        {/* The platform fee is part of the tow's price: it is never shown as a line of its own. */}
                        <Row label={t(`${ns}.offers.service`)} value={money(towValue(ct))} />
                        {parseFloat(ct.taxes) > 0 ? <Row label={t(`${ns}.offers.taxes`)} value={money(ct.taxes)} /> : null}
                        <View style={{ height: 1, backgroundColor: SC.borderSoft }} />
                        <Row label={t(`${ns}.offers.total`)} value={money(ct.amount)} bold />
                    </View>
                    {terms ? <Note tone="amber">{t(`${ns}.offers.distanceNote`, { base: money(terms.base), miles: terms.includedMiles, perMile: money(terms.perMile) })}</Note> : null}
                    {request?.towingDetails && typeof request.towingDetails !== 'string' && request.towingDetails.destinationTBD ? <Note tone="amber">{t('towing.places.tbdNote')}</Note> : null}
                    <TouchableOpacity onPress={() => router.push({ pathname: '/payment-cards', params: { returnTo: RETURN_TO_BACK } })} style={{ ...CARD_STYLE, padding: 14 }} className="flex-row items-center" activeOpacity={0.8}>
                        <CreditCard size={20} color={SC.blue} />
                        <Text className="font-outfit-semibold flex-1" style={{ marginLeft: 10, color: SC.text }}>{payment.selectedLabel}</Text>
                        <ChangeBadge label={t(`${ns}.offers.change`)} />
                    </TouchableOpacity>
                    <Note tone="blue">{t(`${ns}.offers.pay.hold`)}</Note>
                    {notice ? <Note tone="amber">{notice}</Note> : null}
                </ScrollView>
                <Footer label={t(`${ns}.offers.pay.confirm`, { total: money(ct.amount) })} onPress={confirmSelect} loading={busy} disabled={!payment.selectedId} tone="confirm" />
            </View>
        );
    }

    // ── The waiting hub: what was asked and how many quotes came in ──
    if (view === 'hub' && !cancelled) {
        const details = parseTowingDetails(request?.towingDetails);
        const newest = [...offers].sort((x, y) => Date.parse(y.createdAt ?? '') - Date.parse(x.createdAt ?? ''))[0];
        const agoLabel = (iso?: string | null) => {
            const at = iso ? Date.parse(iso) : NaN;
            if (!Number.isFinite(at)) return '';
            const mins = Math.max(0, Math.floor((now.getTime() - at) / 60000));
            if (mins < 1) return t('dashboard.timeAgo.justNow');
            if (mins < 60) return t('dashboard.timeAgo.minutes', { count: mins });
            if (mins < 1440) return t('dashboard.timeAgo.hours', { count: Math.floor(mins / 60) });
            return t('dashboard.timeAgo.days', { count: Math.floor(mins / 1440) });
        };
        const rows: HubRow[] = [
            { key: 'vehicle', kind: 'vehicle', label: t(`${ns}.offers.hub.vehicle`), value: request?.car || '—' },
            { key: 'pickup', kind: 'pickup', label: t(`${ns}.offers.hub.pickup`), value: request?.address || '—' },
            ...(service === 'towing'
                ? [{ key: 'destination', kind: 'destination' as const, label: t(`${ns}.offers.hub.destination`), value: details?.destinationTBD ? t(`${ns}.offers.hub.destinationTbd`) : details?.destinationAddress || '—' }]
                : []),
            { key: 'when', kind: 'when', label: t(`${ns}.offers.hub.when`), value: formatLocalDateTime(request?.date, i18n.language) || t(`${ns}.offers.hub.now`) },
        ];
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                {header}
                {notice ? <View style={{ paddingHorizontal: 20, paddingTop: 12 }}><Note tone="amber">{notice}</Note></View> : null}
                <WaitingHub
                    closeAt={null}
                    closed={false}
                    offerCount={sorted.length}
                    latestAgo={agoLabel(newest?.createdAt)}
                    refCode={refLabel(request?.refCode, String(requestId))}
                    elapsedFrom={request?.createdAt}
                    rows={rows}
                    services={[]}
                    onCompare={() => { setNotice(null); setView('list'); }}
                    onCancel={cancelRequest}
                    onHome={() => router.replace('/(tabs)/dashboard')}
                    cancelLabel={t(`${ns}.offers.cancelRequest`)}
                    copy={{
                        eyebrow: t(`${ns}.offers.hub.eyebrow`),
                        title: t(`${ns}.offers.hub.title`),
                        sub: t(`${ns}.offers.hub.sub`),
                        privacy: t(`${ns}.offers.hub.privacy`),
                        requestTitle: t(`${ns}.offers.hub.requestTitle`),
                        compare: t(`${ns}.offers.hub.compare`),
                        offersReceived: (count) => t(`${ns}.offers.hub.quotesReceived`, { count }),
                        noOffers: t(`${ns}.offers.hub.noQuotes`),
                        reviewing: t(`${ns}.offers.hub.reviewing`),
                        pill: t(`${ns}.offers.hub.pill`),
                        clockTitle: t(`${ns}.offers.hub.clockTitle`),
                        clockNote: t(`${ns}.offers.hub.clockNote`),
                    }}
                />
            </View>
        );
    }

    // ── The list ──
    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }}>
            {header}
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 28, gap: 14 }}>
                <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 18, padding: 18, gap: 10 }}>
                    <View className="flex-row items-center" style={{ gap: 12 }}>
                        <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                            {service === 'locksmith' ? <KeyRound size={22} color="#FFFFFF" /> : <TowTruckIcon size={22} color="#FFFFFF" />}
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-bold" style={{ ...TYPE.group, color: '#FFFFFF' }}>{cancelled ? t(`${ns}.offers.cancelled`) : sorted.length > 0 ? t(`${ns}.offers.quotesIn`, { count: sorted.length }) : t(`${ns}.offers.waiting`)}</Text>
                            {request ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#DCE6FF' }}>{refLabel(request.refCode, request.id)}</Text> : null}
                        </View>
                    </View>
                    {!cancelled ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#DCE6FF' }}>{sorted.length > 0 ? t(`${ns}.offers.compareSub`) : t(`${ns}.offers.waitingSub`)}</Text> : null}
                </LinearGradient>

                {notice ? <Note tone="amber">{notice}</Note> : null}

                {sorted.map((offer) => (
                    <OfferCard key={offer.id} ns={ns} offer={offer} selectable={canSelectTow(offer, now)} onSelect={() => { setNotice(null); setChosenId(offer.id); }} />
                ))}

                {!cancelled ? (
                    <TouchableOpacity onPress={cancelRequest} activeOpacity={0.85} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: '#E6EAF2', marginTop: 6 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t(`${ns}.offers.cancelRequest`)}</Text>
                    </TouchableOpacity>
                ) : null}
            </ScrollView>
        </View>
    );
}

function OfferCard({ ns, offer, selectable, onSelect }: { ns: OfferService; offer: MarketplaceOffer; selectable: boolean; onSelect: () => void }) {
    const { t, i18n } = useTranslation();
    const reputation = providerReputation(offer);
    const total = totalOf(offer);
    const terms = distanceTerms(offer);
    const kind = quoteKind(offer);
    const eta = etaText(offer);
    return (
        <View style={{ ...CARD_STYLE, padding: 16, gap: 10 }} testID={`tow-offer-${offer.id}`}>
            <View className="flex-row items-center" style={{ gap: 12 }}>
                {/* Who it is stays reserved until the owner picks the quote (as with technicians): a lock tile, no photo and no exact data. */}
                <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: SC.blueSoft }} testID={`tow-offer-lock-${offer.id}`}>
                    <Lock size={20} color={SC.blue} />
                </View>
                <View className="flex-1" style={{ gap: 2 }}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }} numberOfLines={1}>{offer.providerName || t(`${ns}.offers.provider`)}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted }} numberOfLines={1}>{t(`${ns}.offers.revealedOnSelect`)}</Text>
                </View>
                {kind !== 'other' ? (
                    <View className="rounded-full" style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: SC.blueSoft }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.6, color: SC.blue }}>{t(kind === 'fixed' ? `${ns}.offers.fixed` : `${ns}.offers.distance`)}</Text>
                    </View>
                ) : null}
            </View>

            {reputation ? (
                <View style={{ gap: 8 }} testID={`tow-offer-reputation-${offer.id}`}>
                    {reputation.rating !== null || reputation.reviews > 0 || reputation.tows > 0 ? (
                        <View className="flex-row flex-wrap items-center" style={{ columnGap: 8, rowGap: 2 }}>
                            {reputation.rating !== null ? (
                                <View className="flex-row items-center" style={{ gap: 4 }}>
                                    <Star size={14} color="#F5A623" fill="#F5A623" />
                                    <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text }}>{reputation.rating.toFixed(1)}</Text>
                                </View>
                            ) : null}
                            {reputation.reviews > 0 ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted }}>{t(`${ns}.offers.reviews`, { count: reputation.reviews })}</Text> : null}
                            {reputation.reviews > 0 && reputation.tows > 0 ? <Text style={{ ...TYPE.helper, color: SC.mutedLight }}>·</Text> : null}
                            {reputation.tows > 0 ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted }}>{t(`${ns}.offers.tows`, { count: reputation.tows })}</Text> : null}
                        </View>
                    ) : null}
                    {reputation.verified || reputation.memberSince ? (
                        <View className="flex-row flex-wrap" style={{ gap: 6 }}>
                            {reputation.verified ? (
                                <View className="flex-row items-center rounded-full" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: SC.greenSoft }}>
                                    <ShieldCheck size={13} color={SC.greenText} />
                                    <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: SC.greenText }}>{t(`${ns}.offers.verified`)}</Text>
                                </View>
                            ) : null}
                            {reputation.memberSince ? (
                                <View className="flex-row items-center rounded-full" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#EEF1F6' }}>
                                    <CalendarDays size={13} color={SC.muted} />
                                    <Text className="font-outfit-semibold" style={{ ...TYPE.caption, color: SC.muted }}>{t(`${ns}.offers.memberSince`, { date: reputation.memberSince.toLocaleDateString(i18n.language, { month: 'short', year: 'numeric' }) })}</Text>
                                </View>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            ) : null}

            {offer.note ? (
                <View style={{ gap: 2, padding: 12, borderRadius: 12, backgroundColor: SC.blueSoft }} testID={`tow-offer-note-${offer.id}`}>
                    <Text className="font-outfit-bold tracking-widest" style={{ fontSize: 12, color: SC.blue }}>{t(`${ns}.offers.note`).toUpperCase()}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.text }}>{offer.note}</Text>
                </View>
            ) : null}

            <View className="flex-row items-end justify-between">
                <View>
                    <Text className="font-outfit-bold" style={{ fontSize: 28, letterSpacing: -0.6, color: total === null ? SC.mutedLight : SC.text }}>{total === null ? '—' : money(total)}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.caption, color: SC.muted }}>{total === null ? t(`${ns}.offers.totalPending`) : t(`${ns}.offers.totalIncludes`)}</Text>
                </View>
                {eta ? (
                    <View className="flex-row items-center" style={{ gap: 6 }}>
                        <Clock size={16} color={SC.blue} />
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>{eta}</Text>
                    </View>
                ) : null}
            </View>

            {terms ? (
                <Note tone="amber">{t(`${ns}.offers.distanceNote`, { base: money(terms.base), miles: terms.includedMiles, perMile: money(terms.perMile) })}</Note>
            ) : null}
            {total === null ? <Note tone="amber">{t(`${ns}.offers.cannotSelect`)}</Note> : null}

            <TouchableOpacity onPress={onSelect} disabled={!selectable} activeOpacity={0.85} accessibilityRole="button" accessibilityState={{ disabled: !selectable }} style={{ opacity: selectable ? 1 : 0.5 }} testID={`tow-select-${offer.id}`}>
                <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#FFFFFF' }}>{t(`${ns}.offers.select`)}</Text>
                </LinearGradient>
            </TouchableOpacity>
        </View>
    );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
    return (
        <View className="flex-row items-center justify-between">
            <Text className={bold ? 'font-outfit-bold' : 'font-outfit-regular'} style={{ ...TYPE.body, color: bold ? SC.text : SC.muted }}>{label}</Text>
            <Text className={bold ? 'font-outfit-bold' : 'font-outfit-semibold'} style={{ ...TYPE.body, color: SC.text }}>{value}</Text>
        </View>
    );
}

export default function TowingOffersScreen() {
    return <ProviderOffersScreen service="towing" />;
}
