import { PulseDot } from '@/components/appointments/MechanicArrivalCard';
import { AO, card, IconName, RequestSummaryRows, Stars, SummaryRow } from '@/components/offer/OfferSections';
import { formatEtaTime } from '@/hooks/useAppointmentEta';
import { type VisitStage } from '@/hooks/useOnSiteProgress';
import type { TowStage } from '@/lib/dao/TowStageDAO';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';
import type { AssistanceClientSummary, AssistanceOfferSummary } from '@/lib/dao/interfaces';
import type { LatLng } from '@/lib/maps/polyline';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { useTowTranslation } from './towContext';
import { Image, LayoutAnimation, Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { OwnerRouteMap } from './OwnerRouteMap';
import { type ChatAvailability } from '@/lib/chat/chatAvailability';

/* Owner's "Assistance accepted" screen (Vehicle Owner — Assistance Accepted design). */

const K = 'appointments.ownerAccepted';

type Mechanic = AssistanceOfferSummary['mechanic'];
export type Shop = NonNullable<AssistanceOfferSummary['shop']>;

/** Opens the shop in the phone's maps: by coordinates when known, else by its address. */
function openShopInMaps(shop: Shop) {
    const hasCoords = typeof shop.lat === 'number' && typeof shop.lng === 'number';
    const q = hasCoords ? `${shop.lat},${shop.lng}` : encodeURIComponent(shop.address ?? '');
    const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    Linking.openURL(url).catch(() => undefined);
}

export type OwnerTab = 'status' | 'checkin' | 'info' | 'obd' | 'mechanic' | 'budget';

/** `title`/`icon`/`color` override the default "Assistance accepted" (a video call reflects its close-out state). */
export function AcceptedHeader({ title, icon = 'checkmark', color = AO.green }: { title?: string; icon?: IconName; color?: string }) {
    const { t } = useTowTranslation();
    return (
        <View className="flex-row items-center" style={{ gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color, alignItems: 'center', justifyContent: 'center', shadowColor: color, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.45, shadowRadius: 8, elevation: 4 }}>
                <Ionicons name={icon} size={20} color="#fff" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 22, color: AO.text, letterSpacing: -0.6 }} testID="owner-accepted-title">{title ?? t(`${K}.title`)}</Text>
            </View>
        </View>
    );
}

/**
 * The chat button of the technician / client cards. Greyed means blocked: when the situation does not call for a
 * chat (the job ended, or nobody accepted yet) the button does nothing and the chat cannot be entered.
 */
function ChatButton({ onPress, availability, label, testID }: { onPress: () => void; availability: ChatAvailability; label: string; testID: string }) {
    const off = availability !== 'open';
    return (
        <TouchableOpacity
            onPress={onPress}
            disabled={off}
            accessibilityLabel={label}
            accessibilityState={{ disabled: off }}
            style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: off ? '#F1F3F8' : AO.blueSoft, alignItems: 'center', justifyContent: 'center' }}
            testID={testID}
        >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={off ? '#A8B0C2' : AO.blue} />
        </TouchableOpacity>
    );
}

/** The company a provider works through, under the person's name. */
function CompanyLine({ name, testID }: { name: string; testID?: string }) {
    return (
        <View className="flex-row items-center" style={{ gap: 5, marginTop: 1 }} testID={testID}>
            <Ionicons name="business-outline" size={14} color={AO.muted} />
            <Text className="font-outfit-semibold" numberOfLines={1} style={{ fontSize: 13, color: AO.muted, flexShrink: 1 }}>{name}</Text>
        </View>
    );
}

/** The assigned technician, with a chat button: contact goes through the in-app chat, there is no call button. */
export function OwnerMechanicCard({ mechanic, onMessage, chat = 'open', shop = false, shopInfo = null, company = null }: { mechanic: Mechanic | null; /** The company a tow or locksmith provider works through, shown under the person. */ company?: string | null; onMessage: () => void; chat?: ChatAvailability; /** The work is done at the provider's shop: it is the repair shop that was assigned. */ shop?: boolean; shopInfo?: Shop | null }) {
    const { t } = useTowTranslation();
    return (
        <View style={[card, { borderRadius: 16, padding: 10, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }]} testID="owner-mechanic-card">
            {mechanic?.profileImage ? (
                <Image source={{ uri: mechanic.profileImage }} style={{ width: 40, height: 40, borderRadius: 20 }} />
            ) : (
                <LinearGradient colors={['#4A7BFF', AO.blueDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
                    {mechanic?.initials ? (
                        <Text className="font-outfit-bold" style={{ color: '#fff', fontSize: 14 }}>{mechanic.initials}</Text>
                    ) : (
                        <Ionicons name="person" size={18} color="#fff" />
                    )}
                </LinearGradient>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.8, color: AO.muted }}>{t(shop ? `${K}.assignedShop` : `${K}.assignedTechnician`)}</Text>
                {/* At a shop: the business name is the title, and the person who will attend goes under it. */}
                <View className="flex-row items-center" style={{ gap: 6, marginTop: 1 }}>
                    <Text className="font-outfit-bold" numberOfLines={1} style={{ fontSize: 15, color: AO.text, letterSpacing: -0.2, flexShrink: 1 }}>
                        {(shop && shopInfo?.name) || (mechanic?.displayName ?? t('requestAssistance.mechanicFound.technicianFallback'))}
                    </Text>
                    {!(shop && shopInfo?.name) && mechanic?.avgRating != null && <Stars rating={mechanic.avgRating} />}
                </View>
                {!shop && company ? <CompanyLine name={company} testID="owner-provider-company" /> : null}
                {shop && shopInfo?.name && mechanic?.displayName ? (
                    <View className="flex-row items-center" style={{ gap: 6, marginTop: 1 }}>
                        <Text className="font-outfit-semibold" numberOfLines={1} style={{ fontSize: 13, color: AO.muted, flexShrink: 1 }} testID="owner-shop-person">{mechanic.displayName}</Text>
                        {mechanic.avgRating != null && <Stars rating={mechanic.avgRating} />}
                    </View>
                ) : null}
                {shop && shopInfo?.address ? (
                    <Text className="font-outfit-regular" numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: AO.muted, marginTop: 2 }} testID="owner-shop-address">{shopInfo.address}</Text>
                ) : null}
            </View>
            <ChatButton onPress={onMessage} availability={chat} label={t(`${K}.message`)} testID="owner-message-button" />
        </View>
    );
}

const TABS: { id: OwnerTab; icon: IconName }[] = [
    { id: 'status', icon: 'time-outline' },
    { id: 'checkin', icon: 'qr-code-outline' },
    { id: 'info', icon: 'document-text-outline' },
    { id: 'obd', icon: 'speedometer-outline' },
    { id: 'mechanic', icon: 'construct-outline' },
    { id: 'budget', icon: 'cash-outline' },
];

/**
 * `hideCheckIn`: video calls are remote and have no check-in. `showObd`: only video calls carry
 * the owner's OBD scanner report; `obdDot` flags codes not seen yet. `labels` renames tabs (the
 * mechanic's "mechanic" tab is the client).
 */
export function OwnerTabs({ active, onChange, checkInDot, hideCheckIn = false, showObd = false, obdDot = false, labels }: { active: OwnerTab; onChange: (tab: OwnerTab) => void; checkInDot: boolean; hideCheckIn?: boolean; showObd?: boolean; obdDot?: boolean; labels?: Partial<Record<OwnerTab, string>> }) {
    const { t } = useTowTranslation();
    return (
        <View className="flex-row" style={{ gap: 4, padding: 4, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: AO.border }}>
            {TABS.filter((tab) => !(hideCheckIn && tab.id === 'checkin') && (showObd || tab.id !== 'obd')).map((tab) => {
                const on = active === tab.id;
                return (
                    <TouchableOpacity
                        key={tab.id}
                        onPress={() => onChange(tab.id)}
                        testID={`tab-button-${tab.id}`}
                        style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 9, paddingBottom: 8, borderRadius: 12, backgroundColor: on ? AO.blue : 'transparent', ...(on ? { shadowColor: AO.blue, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 3 } : null) }}
                    >
                        <Ionicons name={tab.icon} size={17} color={on ? '#fff' : AO.muted} />
                        <Text className="font-outfit-bold" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 13, color: on ? '#fff' : AO.muted }}>
                            {labels?.[tab.id] ?? t(`${K}.tabs.${tab.id}`)}
                        </Text>
                        {((tab.id === 'checkin' && checkInDot) || (tab.id === 'obd' && obdDot)) && !on && (
                            <View style={{ position: 'absolute', top: 6, right: '22%', width: 9, height: 9, borderRadius: 5, backgroundColor: AO.red, borderWidth: 2, borderColor: '#fff' }} />
                        )}
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

export function CheckInBanner({ onPress, shop = false }: { onPress: () => void; shop?: boolean }) {
    const { t } = useTowTranslation();
    return (
        <TouchableOpacity onPress={onPress} className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: AO.blueSofter, borderWidth: 1, borderColor: AO.blueSoft }} testID="owner-checkin-banner">
            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="qr-code-outline" size={18} color={AO.blue} />
            </View>
            <Text className="font-outfit-regular" style={{ flex: 1, fontSize: 13, color: AO.text, lineHeight: 17 }}>
                <Text className="font-outfit-bold">{t(`${K}.checkInBannerBold`)}</Text> {t(shop ? `${K}.checkInBannerRestShop` : `${K}.checkInBannerRest`)}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={AO.blue} />
        </TouchableOpacity>
    );
}

function EtaRing({ progress, children }: { progress: number; children: React.ReactNode }) {
    const r = 46;
    const c = 2 * Math.PI * r;
    return (
        <View style={{ width: 108, height: 108 }}>
            <Svg width={108} height={108} viewBox="0 0 108 108">
                <Circle cx={54} cy={54} r={r} stroke={AO.blueSoft} strokeWidth={9} fill="none" />
                <Circle cx={54} cy={54} r={r} stroke={AO.blue} strokeWidth={9} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - progress)} transform="rotate(-90 54 54)" />
            </Svg>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
        </View>
    );
}

export function OwnerEtaCard({ status, departed, scheduledFor, minutesAway, etaTime, loading, mechanicName, destination, mechanicCoords, polyline, delivering = false, towStage = null, shop = false, shopDate = null, shopInfo = null }: {
    /** A tow carrying the vehicle to the destination: the card follows the truck on the map, with the time to the destination. */
    delivering?: boolean;
    /** Where a tow is after the check-in: the card says "hooked up" or "delivered" instead of the generic "service initiated". */
    towStage?: TowStage | null;
    shopInfo?: Shop | null;
    /** In-shop work: the owner brings the vehicle on the agreed day and time. Nobody heads out, so there is no route, map or "getting ready". */
    shop?: boolean;
    /** The agreed day and time at the shop (ISO). */
    shopDate?: string | null;
    status: string;
    /** A scheduled service still days away (ISO): shown as "scheduled for" instead of "getting ready". */
    scheduledFor?: string | null;
    /** The mechanic tapped "Head out". Before that there is no live position or ETA to show. */
    departed: boolean;
    minutesAway: number | null;
    etaTime: string | null;
    loading: boolean;
    mechanicName: string;
    destination: LatLng | null;
    mechanicCoords: LatLng | null;
    polyline: string | null;
}) {
    const { t, i18n } = useTowTranslation();
    // The ring fills as the mechanic gets closer: measured against the longest ETA seen on this screen.
    const startRef = React.useRef<number | null>(null);
    if (minutesAway !== null && (startRef.current === null || minutesAway > startRef.current)) startRef.current = minutesAway;
    const start = startRef.current;

    // Only a job that is really over reads "finished". Right after the owner picks a quote the appointment is still the open request
    // ('pending' / 'offered') for a moment before it turns 'accepted': that is "getting ready", not a flash of "Service finished".
    const over = ['awaiting_confirmation', 'completed', 'disputed', 'cancelled', 'canceled'].includes(status);
    const working = status === 'started' || status === 'in_progress';
    const hooked = !over && working && !delivering && towStage === 'hooked';
    const delivered = !over && working && towStage === 'delivered';
    const onSite = !delivering && !hooked && !delivered && working;
    const assigned = !over && !working && !delivering && (status !== 'accepted' || !departed);
    // Accepted (or just chosen) but not yet headed out: the mechanic is getting ready.
    const upcoming = assigned && status === 'accepted' && !!scheduledFor;
    const preparing = assigned && !upcoming;
    const enRoute = (status === 'accepted' && departed) || delivering;
    const progress = preparing || upcoming ? 0.05 : !enRoute ? 1 : minutesAway === null || !start ? 0.05 : Math.min(1, Math.max(0.05, 1 - minutesAway / start));

    const pill = upcoming ? t(`${K}.upcoming`) : preparing ? t(`${K}.preparing`) : delivering ? t(`${K}.deliveringPill`) : delivered ? t(`${K}.deliveredPill`) : hooked ? t(`${K}.hookedPill`) : enRoute ? t(`${K}.enRoute`) : onSite ? t(`${K}.onSite`) : t(`${K}.done`);
    const live = enRoute || preparing || upcoming;
    const pillColor = live ? AO.blue : AO.greenText;
    const pillBg = live ? AO.blueSoft : AO.greenSoft;

    const headline = upcoming
        ? t(`${K}.upcomingTitle`, { date: formatLocalDateTime(scheduledFor, i18n.language) })
        : preparing
        ? t(`${K}.preparingTitle`, { name: mechanicName })
        : enRoute
        ? loading
            ? t(`${K}.calculating`)
            : minutesAway !== null
                ? t(`${K}.minAway`, { count: minutesAway })
                : delivering
                    ? t(`${K}.deliveringTitle`)
                    : t(`${K}.onTheWay`)
        : delivered
            ? t(`${K}.deliveredTitle`)
            : hooked
                ? t(`${K}.hookedTitle`)
                : onSite
                    ? t(`${K}.onSiteTitle`)
                    : t(`${K}.doneTitle`);

    if (shop) {
        const waiting = assigned;
        return (
            <View style={[card, { padding: 16 }]} testID="owner-eta-card">
                <View className="flex-row items-center" style={{ gap: 16 }}>
                    <EtaRing progress={waiting ? 0.05 : 1}>
                        {waiting ? <Ionicons name="storefront-outline" size={30} color={AO.blue} /> : <Ionicons name="checkmark" size={30} color={AO.greenText} />}
                    </EtaRing>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: waiting ? AO.blueSoft : AO.greenSoft }}>
                            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: waiting ? AO.blue : AO.greenText }} />
                            <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1, color: waiting ? AO.blue : AO.greenText }}>{waiting ? t(`${K}.shopPill`) : pill}</Text>
                        </View>
                        <Text className="font-outfit-bold" style={{ fontSize: 18, color: AO.text, letterSpacing: -0.4, marginTop: 8 }}>{waiting ? t(`${K}.shopTitle`, { name: shopInfo?.name || mechanicName }) : headline}</Text>
                        {waiting ? (
                            <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted, marginTop: 2 }} testID="owner-eta-shop">
                                {shopDate ? t(`${K}.shopHint`, { date: formatLocalDateTime(shopDate, i18n.language) }) : t(`${K}.shopHintNoDate`)}
                            </Text>
                        ) : shopInfo?.name ? (
                            <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted, marginTop: 2 }}>{shopInfo.name}</Text>
                        ) : null}
                    </View>
                </View>
                {shopInfo?.address ? (
                    <View style={{ marginTop: 14, gap: 10 }}>
                        <View className="flex-row items-start" style={{ gap: 8 }}>
                            <Ionicons name="location-outline" size={18} color={AO.red} style={{ marginTop: 1 }} />
                            <Text className="font-outfit-semibold" style={{ flex: 1, fontSize: 15, lineHeight: 21, color: AO.text }}>{shopInfo.address}</Text>
                        </View>
                        <TouchableOpacity onPress={() => openShopInMaps(shopInfo)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: AO.blueSoft }} testID="owner-shop-directions">
                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: AO.blue }}>{t(`${K}.shopDirections`)}</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>
        );
    }

    return (
        <View style={[card, { padding: 16, paddingBottom: 14 }]} testID="owner-eta-card">
            <View className="flex-row items-center" style={{ gap: 16 }}>
                <EtaRing progress={progress}>
                    {enRoute && minutesAway !== null ? (
                        <>
                            <Text className="font-outfit-bold" style={{ fontSize: 26, color: AO.blueDark, letterSpacing: -0.8, lineHeight: 28 }}>{minutesAway}</Text>
                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: AO.muted }}>{t(`${K}.min`)}</Text>
                        </>
                    ) : (
                        <Ionicons name={upcoming ? 'calendar-outline' : live ? 'time-outline' : 'checkmark'} size={30} color={live ? AO.blue : AO.greenText} />
                    )}
                </EtaRing>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 100, backgroundColor: pillBg }}>
                        {enRoute ? <PulseDot color={AO.blue} size={6} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pillColor }} />}
                        <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1, color: pillColor }}>{pill}</Text>
                    </View>
                    <Text className="font-outfit-bold" style={{ fontSize: 18, color: AO.text, letterSpacing: -0.4, marginTop: 8 }}>{headline}</Text>
                    {upcoming && (
                        <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted, marginTop: 2 }} testID="owner-eta-upcoming">
                            {t(`${K}.upcomingHint`, { name: mechanicName })}
                        </Text>
                    )}
                    {preparing && (
                        <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted, marginTop: 2 }} testID="owner-eta-preparing">
                            {t(`${K}.preparingHint`)}
                        </Text>
                    )}
                    {enRoute && (
                        <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted, marginTop: 2 }}>
                            {t(`${K}.eta`)}{' '}
                            <Text className="font-outfit-bold" style={{ color: AO.blue }}>{etaTime ? formatEtaTime(etaTime) : '--'}</Text>
                        </Text>
                    )}
                </View>
            </View>
            {status === 'accepted' || delivering ? (<>
            <View style={{ marginTop: 14 }}>
                <OwnerRouteMap destination={destination} mechanic={preparing || upcoming ? null : mechanicCoords} polyline={preparing || upcoming ? null : polyline} waitingPosition={enRoute && !mechanicCoords && !loading} />
            </View>
            <View className="flex-row items-center" style={{ gap: 10, marginTop: 10 }}>
                <View className="flex-row items-center" style={{ gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: AO.blue }} />
                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted }}>{mechanicName}</Text>
                </View>
                <View style={{ flex: 1, height: 1, backgroundColor: AO.border }} />
                <View className="flex-row items-center" style={{ gap: 4 }}>
                    <Ionicons name="location-outline" size={15} color={AO.red} />
                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.muted }}>{t(delivering ? `${K}.destination` : `${K}.yourLocation`)}</Text>
                </View>
            </View>
            </>) : null}
        </View>
    );
}


type TimelineState = 'done' | 'current' | 'pending';

/**
 * The Status tab of an on-site assistance, as a vertical timeline (the same one a video call has): accepted, on the way, check-in,
 * the vehicle being checked, the fix, the close-out. Says what is happening now and what comes next.
 * The server announces head-out, check-in and close; the steps between check-in and close are read from the visit.
 */
export function OwnerVisitTimeline({ status, departed, stage, minutesAway, arrivedAt, shop = false, parts = null, towStage = null }: {
    /** A tow's own stages after the check-in (MA-725): the vehicle hooked up, on its way to the destination, delivered. Null until the first. */
    towStage?: TowStage | null;
    /** The technician's parts purchase: adds the "Getting the parts" step between the check and the fix. */
    parts?: 'waiting' | 'approved' | 'out' | 'bought' | null;
    /** In-shop work: the owner goes to the shop, so the "on the way" step is about bringing the vehicle. */
    shop?: boolean;
    status: string;
    departed: boolean;
    stage: VisitStage;
    minutesAway: number | null;
    arrivedAt?: string | null;
}) {
    const { t, i18n, tow } = useTowTranslation();
    const P = `${K}.timeline`;
    const S = shop ? `${P}Shop` : P;
    const onSite = status === 'in_progress' || status === 'started';
    const closing = status === 'awaiting_confirmation' || status === 'disputed';
    const completed = status === 'completed';
    // Index of the step in progress; everything before it is done, everything after is pending. All done once completed.
    // In a shop there is no head-out and no separate vehicle check: accepted, check-in, fixing, closed (indexes 0-3 of `steps` below).
    const current = shop
        ? completed ? 4 : closing || (onSite && stage === 'wrapping') ? 3 : onSite ? 2 : 1
        : tow
        // A tow has no inspection or fix: after the check-in come the hook-up, the road to the destination and the close-out.
        ? completed ? 6 : closing || towStage === 'delivered' ? 5 : onSite ? (towStage === 'en_route_dropoff' ? 4 : 3) : 1
        : completed
        ? 6
        : closing
        ? 5
        : onSite
        ? stage === 'wrapping' ? 5 : stage === 'fixing' ? 4 : 3
        : 1;
    // Once the assistance is over nobody needs the whole path: it stays folded, and opens on tap.
    const [open, setOpen] = React.useState(!completed);
    React.useEffect(() => { setOpen(!completed); }, [completed]);
    const arrivedSub = arrivedAt ? formatLocalDateTime(arrivedAt, i18n.language) : t(`${K}.checkInAt`);

    const allSteps: { key: string; title: string; sub: string }[] = [
        { key: 'accepted', title: t(`${P}.accepted`), sub: t(`${S}.acceptedSub`) },
        {
            key: 'route',
            title: t(`${S}.route`),
            sub: current > 1
                ? t(`${S}.routeDone`)
                : departed && !shop
                ? minutesAway !== null ? t(`${P}.routeMinAway`, { count: minutesAway }) : t(`${P}.routeOn`)
                : t(`${S}.routeReady`),
        },
        { key: 'arrived', title: t(`${S}.arrived`), sub: current > 2 ? arrivedSub : t(`${S}.arrivedSub`) },
        { key: 'inspecting', title: t(`${P}.inspecting`), sub: current === 3 ? t(`${P}.inspectingNow`) : current > 3 ? t(`${P}.inspectingDone`) : t(`${P}.inspectingLater`) },
        { key: 'fixing', title: t(`${P}.fixing`), sub: current === 4 ? t(`${P}.fixingNow`) : current > 4 ? t(`${P}.fixingDone`) : t(`${P}.fixingLater`) },
        {
            key: 'closing',
            title: t(`${P}.closing`),
            sub: completed ? t(`${P}.closingDone`) : status === 'disputed' ? t(`${P}.closingDisputed`) : closing ? t(`${P}.closingWaiting`) : current === 5 ? t(`${P}.closingNow`) : t(`${P}.closingLater`),
        },
    ];
    // The parts step sits between the check and the fix; while the purchase is not done it is the one in progress.
    const withParts = !shop && parts !== null;
    const partsOpen = parts === 'waiting' || parts === 'approved' || parts === 'out';
    const cur = !withParts
        ? current
        : onSite && current >= 3 && current <= 4 && !(stage === 'wrapping') ? (partsOpen ? 4 : 5) : current >= 4 ? current + 1 : current;
    const partsStep = { key: 'parts', title: t(`${P}.parts`), sub: parts === 'bought' || cur > 4 ? t(`${P}.partsDone`) : parts === 'out' ? t(`${P}.partsOut`) : parts === 'approved' ? t(`${P}.partsApproved`) : t(`${P}.partsWaiting`) };
    const T = `${K}.timelineTow`;
    const towSteps = [
        allSteps[0],
        allSteps[1],
        allSteps[2],
        { key: 'hook', title: t(`${T}.hook`), sub: current === 3 ? t(`${T}.hookNow`) : current > 3 ? t(`${T}.hookDone`) : t(`${T}.hookLater`) },
        { key: 'dropoff', title: t(`${T}.dropoff`), sub: current === 4 ? t(`${T}.dropoffNow`) : current > 4 ? t(`${T}.dropoffDone`) : t(`${T}.dropoffLater`) },
        allSteps[5],
    ];
    const steps = shop
        ? [
            allSteps[0],
            allSteps[2],
            { ...allSteps[4], sub: current === 2 ? t(`${P}.fixingNow`) : current > 2 ? t(`${P}.fixingDone`) : t(`${S}.fixingLater`) },
            { ...allSteps[5], sub: completed ? t(`${P}.closingDone`) : status === 'disputed' ? t(`${P}.closingDisputed`) : closing ? t(`${P}.closingWaiting`) : current === 3 ? t(`${P}.closingNow`) : t(`${P}.closingLater`) },
        ]
        : tow && !shop ? towSteps : withParts ? [...allSteps.slice(0, 4), partsStep, ...allSteps.slice(4)] : allSteps;
    const at = withParts ? cur : current;

    return (
        <View style={[card, { padding: 18 }]} testID="owner-visit-timeline">
            <TouchableOpacity
                onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setOpen((v) => !v); }}
                disabled={!completed}
                activeOpacity={0.7}
                accessibilityRole={completed ? 'button' : 'header'}
                accessibilityState={completed ? { expanded: open } : undefined}
                className="flex-row items-center justify-between"
                style={{ marginBottom: open ? 16 : 0 }}
                testID="owner-visit-timeline-toggle"
            >
                <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 24, color: AO.text }}>{t(`${P}.title`)}</Text>
                {completed ? <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={AO.muted} /> : null}
            </TouchableOpacity>
            {open ? steps.map((step, i) => {
                const last = i === steps.length - 1;
                const state: TimelineState = i < at ? 'done' : i === at ? 'current' : 'pending';
                const done = state === 'done';
                const now = state === 'current';
                return (
                    <View key={step.key} style={{ flexDirection: 'row', gap: 14 }}>
                        <View style={{ alignItems: 'center' }}>
                            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? '#DDF1E7' : now ? '#DCE6FB' : '#F1F3F8' }}>
                                {done ? (
                                    <Ionicons name="checkmark" size={17} color="#2E9468" />
                                ) : (
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: now ? AO.blue : AO.mutedLight }}>{i + 1}</Text>
                                )}
                            </View>
                            {!last ? <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: done ? '#BFE3D0' : '#E6EAF3', minHeight: 20 }} /> : null}
                        </View>
                        <View style={{ flex: 1, paddingBottom: last ? 0 : 18 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: state === 'pending' ? AO.mutedLight : AO.text }}>{step.title}</Text>
                            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: now ? AO.blue : AO.muted }}>{step.sub}</Text>
                        </View>
                    </View>
                );
            }) : null}
        </View>
    );
}

export function OwnerTechnicianPanel({ mechanic, company = null }: { mechanic: Mechanic | null; /** The company a tow or locksmith provider works through. */ company?: string | null }) {
    const { t, i18n } = useTowTranslation();
    if (!mechanic) return null;

    const firstName = mechanic.displayName?.split(' ')[0] ?? '';
    const specialties = mechanic.specialties ?? [];
    const aseCodes = mechanic.aseCodes ?? [];
    // Other certifications the technician loaded and the Hub verified: "Name · Issuer", one per line.
    const otherCerts = (mechanic.certifications ?? [])
        .map((c) => [c.name?.trim(), c.issuer?.trim()].filter(Boolean).join(' · '))
        .filter(Boolean);
    const memberSince = mechanic.memberSince
        ? new Date(mechanic.memberSince).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })
        : null;

    const rows: (SummaryRow | null)[] = [
        company ? { icon: 'business-outline', label: t(`${K}.rows.company`), value: company } : null,
        {
            icon: 'star-outline',
            label: t(`${K}.rows.rating`),
            value: (
                <View className="flex-row items-center flex-wrap justify-end" style={{ gap: 6 }}>
                    {mechanic.avgRating != null && <Stars rating={mechanic.avgRating} size={13} />}
                    <Text className="font-outfit-medium" style={{ fontSize: 13, color: AO.muted }}>
                        {mechanic.servicesCount > 0
                            ? t('requestAssistance.mechanicFound.servicesCount', { count: mechanic.servicesCount })
                            : t('requestAssistance.mechanicFound.newOnPlatform')}
                    </Text>
                </View>
            ),
        },
        aseCodes.length > 0 || mechanic.aseCertified
            ? { icon: 'shield-checkmark-outline', label: t(`${K}.rows.certification`), value: aseCodes.length > 0 ? t(`${K}.aseCodes`, { codes: aseCodes.join(', ') }) : t(`${K}.aseCertified`), tone: 'green' }
            : null,
        otherCerts.length > 0 ? { icon: 'ribbon-outline', label: t(`${K}.rows.otherCertifications`), value: otherCerts.join('\n'), tone: 'green' } : null,
        mechanic.yearsExperience ? { icon: 'construct-outline', label: t(`${K}.rows.experience`), value: t(`${K}.years`, { years: mechanic.yearsExperience }) } : null,
        mechanic.idVerified ? { icon: 'shield-checkmark-outline', label: t(`${K}.rows.verified`), value: t(`${K}.idChecked`), tone: 'green' } : null,
        memberSince ? { icon: 'calendar-outline', label: t(`${K}.rows.memberSince`), value: memberSince } : null,
    ];

    return (
        <View style={{ gap: 12 }} testID="owner-technician-panel">
            {(mechanic.about || specialties.length > 0) && (
                <View style={[card, { borderRadius: 16, padding: 14, paddingBottom: 16 }]}>
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.8, color: AO.muted }}>
                        {t(`${K}.about`, { name: firstName.toUpperCase() })}
                    </Text>
                    {!!mechanic.about && (
                        <Text className="font-outfit-regular" style={{ fontSize: 13, color: AO.text, lineHeight: 19, marginTop: 6 }}>{mechanic.about}</Text>
                    )}
                    {specialties.length > 0 && (
                        <View className="flex-row flex-wrap" style={{ gap: 6, marginTop: 12 }}>
                            {specialties.map((s) => (
                                <View key={s} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: AO.blueSoft }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: AO.blue }}>{s}</Text>
                                </View>
                            ))}
                        </View>
                    )}
                </View>
            )}
            <RequestSummaryRows large rows={rows.filter((r): r is SummaryRow => r !== null)} />
        </View>
    );
}

/** `payment` is the card row's value (`PaymentCardValue`), resolved by the screen; omitted (the mechanic) hides the row. */
export function OwnerBudgetPanel({ total, payment, totalLabel, video, extendedMinutes = 0, extendedAmount, grandTotal, partsNote }: {
    total: string | null;
    payment?: React.ReactNode;
    totalLabel?: string;
    /** A video call has no parts to approve; instead it can carry extra time bought during the call. */
    video?: boolean;
    extendedMinutes?: number;
    /** What the added time is worth, as a 2-decimal string. */
    extendedAmount?: string | null;
    /** The owner's whole bill: the call plus the extra time. Shown last, only when there is extra time to add up. */
    grandTotal?: string | null;
    /** The "Additional parts" row, a rule and not a fact: its text (omitted = the owner's wording) or `null` to leave it out, e.g. once the assistance is over. */
    partsNote?: string | null;
}) {
    const { t } = useTowTranslation();
    // What adds up (service, extra time) comes first; the total closes it under a line; how it is paid is last.
    const lines: (SummaryRow | null)[] = [
        // With extra time the first row is, by name, the service as it started: the extra time is told apart below it.
        { icon: 'cash-outline', label: totalLabel ?? t(video && extendedMinutes > 0 ? `${K}.rows.initialService` : `${K}.rows.serviceValue`), value: total ? `$${total}` : '—', strong: true },
        video
            ? extendedMinutes > 0
                ? {
                      icon: 'time-outline',
                      // The minutes sit next to the name; the value is what they cost.
                      label: t(`${K}.rows.extendedTimeMinutes`, { minutes: extendedMinutes }),
                      value: extendedAmount ? `$${extendedAmount}` : t(`${K}.extendedTimeValue`, { minutes: extendedMinutes }),
                  }
                : null
            : partsNote === null
                ? null
                : { icon: 'document-text-outline', label: t(`${K}.rows.additionalParts`), value: partsNote ?? t(`${K}.partsOnlyWithApproval`) },
    ];
    const paymentRow: SummaryRow | null = payment !== undefined ? { icon: 'card-outline', label: t(`${K}.rows.payment`), value: payment } : null;
    const shown = lines.filter((r): r is SummaryRow => r !== null);
    if (!grandTotal) {
        return <RequestSummaryRows large rows={paymentRow ? [...shown, paymentRow] : shown} />;
    }
    return (
        <View style={[card, { overflow: 'hidden' }]} testID="owner-budget-total-card">
            {shown.map((r) => (
                <View key={r.label} className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: AO.borderSoft }}>
                    <Ionicons name={r.icon} size={18} color={AO.muted} />
                    <Text className="font-outfit-medium flex-1" style={{ fontSize: 15, color: AO.muted }}>{r.label}</Text>
                    <Text className="font-outfit-bold" style={{ fontSize: 15, color: AO.text }}>{r.value}</Text>
                </View>
            ))}
            {/* The total: set apart by a line and a tinted band, bigger than the rows above it. */}
            <View
                className="flex-row items-center"
                style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 14, backgroundColor: AO.blueSoft, borderTopWidth: 2, borderTopColor: AO.blue }}
            >
                <Text className="font-outfit-bold flex-1" style={{ fontSize: 17, color: AO.text }}>{t(`${K}.rows.total`)}</Text>
                <Text className="font-outfit-bold" style={{ fontSize: 22, color: AO.blue, letterSpacing: -0.4 }}>{`$${grandTotal}`}</Text>
            </View>
            {paymentRow ? (
                <View className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
                    <Ionicons name={paymentRow.icon} size={18} color={AO.muted} />
                    <Text className="font-outfit-medium" style={{ fontSize: 15, color: AO.muted }}>{paymentRow.label}</Text>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>{paymentRow.value}</View>
                </View>
            ) : null}
        </View>
    );
}

type Client = AssistanceClientSummary['client'];

type ClientLike = (Partial<Client> & Pick<Client, 'displayName'>) | null;

/**
 * The mechanic's header card for the vehicle owner — the counterpart of `OwnerMechanicCard`,
 * shown above the sub-navbar. Chat only: no call button.
 */
export function MechanicClientCard({ client, onMessage, chat = 'open' }: { client: ClientLike; onMessage: () => void; chat?: ChatAvailability }) {
    const { t } = useTowTranslation();
    if (!client) return null;
    return (
        <View style={[card, { borderRadius: 16, padding: 10, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }]} testID="mechanic-client-card">
            {client.profileImage ? (
                <Image source={{ uri: client.profileImage }} style={{ width: 40, height: 40, borderRadius: 20 }} />
            ) : (
                <LinearGradient colors={['#4A7BFF', AO.blueDark]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
                    {client.initials ? (
                        <Text className="font-outfit-bold" style={{ color: '#fff', fontSize: 14 }}>{client.initials}</Text>
                    ) : (
                        <Ionicons name="person" size={18} color="#fff" />
                    )}
                </LinearGradient>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.8, color: AO.muted }}>{t('appointments.videoCall.mechanic.clientLabel')}</Text>
                <View className="flex-row items-center" style={{ gap: 6, marginTop: 1 }}>
                    <Text className="font-outfit-bold" numberOfLines={1} style={{ fontSize: 15, color: AO.text, letterSpacing: -0.2, flexShrink: 1 }}>
                        {client.displayName ?? t('appointments.videoCall.mechanic.clientFallback')}
                    </Text>
                    {client.avgRating != null && <Stars rating={client.avgRating} />}
                </View>
            </View>
            <ChatButton onPress={onMessage} availability={chat} label={t(`${K}.message`)} testID="mechanic-client-message" />
        </View>
    );
}

/**
 * The mechanic's view of the vehicle owner — the counterpart of `OwnerTechnicianPanel`.
 * `client` may hold only name/photo (public-profile fallback): the stat rows then stay hidden.
 */
export function ClientInfoPanel({ client }: { client: ClientLike }) {
    const { t, i18n } = useTowTranslation();
    if (!client) return null;

    const memberSince = client.memberSince
        ? new Date(client.memberSince).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })
        : null;
    const hasStats = client.servicesCount !== undefined;
    const ratingCount = client.ratingCount ?? 0;
    // A client mechanics have rated well, more than once, is a safe job; none yet is simply new.
    const highlyRated = client.avgRating != null && client.avgRating >= 4.5 && ratingCount >= 3;

    const rows: (SummaryRow | null)[] = [
        hasStats
            ? {
                  icon: 'star-outline',
                  label: t(`${K}.rows.rating`),
                  value:
                      client.avgRating != null ? (
                          <View className="flex-row items-center justify-end" style={{ gap: 6 }}>
                              <Text className="font-outfit-bold" style={{ fontSize: 15, color: AO.text }}>{client.avgRating.toFixed(1)}</Text>
                              <Stars rating={client.avgRating} size={13} />
                              <Text className="font-outfit-medium" style={{ fontSize: 13, color: AO.muted }}>({ratingCount})</Text>
                          </View>
                      ) : (
                          t(`${K}.notRatedYet`)
                      ),
              }
            : null,
        hasStats
            ? {
                  icon: 'clipboard-outline',
                  label: t(`${K}.rows.requests`),
                  value: client.servicesCount! > 0 ? t(`${K}.requestsMade`, { count: client.servicesCount }) : t('requestAssistance.mechanicFound.newOnPlatform'),
              }
            : null,
        hasStats && (highlyRated || client.servicesCount === 0)
            ? {
                  icon: highlyRated ? 'ribbon-outline' : 'sparkles-outline',
                  label: t(`${K}.rows.reputation`),
                  value: highlyRated ? t(`${K}.highlyRated`) : t(`${K}.firstRequest`),
                  tone: highlyRated ? 'green' : undefined,
              }
            : null,
        client.idVerified ? { icon: 'shield-checkmark-outline', label: t(`${K}.rows.verified`), value: t(`${K}.idChecked`), tone: 'green' } : null,
        memberSince ? { icon: 'calendar-outline', label: t(`${K}.rows.memberSince`), value: memberSince } : null,
    ];
    const visible = rows.filter((r): r is SummaryRow => r !== null);
    if (visible.length === 0) return null;

    return (
        <View testID="mechanic-client-panel">
            <RequestSummaryRows large rows={visible} />
        </View>
    );
}
