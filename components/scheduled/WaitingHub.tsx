import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, Calendar, Car, Clock, CreditCard, Flag, Home, MapPin, Plus, ShieldCheck, Store, Wrench } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { CARD_STYLE, SC } from './ui';

/** `HH`, `MM`, `SS` of the time left, never negative. */
export function countdownParts(closeAt: string | null | undefined, now: number): { h: number; m: number; s: number; left: number } {
    const end = closeAt ? Date.parse(closeAt) : NaN;
    const left = Number.isFinite(end) ? Math.max(0, Math.floor((end - now) / 1000)) : 0;
    return { h: Math.floor(left / 3600), m: Math.floor((left % 3600) / 60), s: left % 60, left };
}

/** How much of the quote window has gone by, 0 to 1. Unknown start: counts from the longest window the backend allows. */
export function elapsedShare(createdAt: string | null | undefined, closeAt: string | null | undefined, now: number, fallbackHours = 48): number {
    const end = closeAt ? Date.parse(closeAt) : NaN;
    if (!Number.isFinite(end)) return 0;
    const start = createdAt ? Date.parse(createdAt) : NaN;
    const total = Number.isFinite(start) && end > start ? end - start : fallbackHours * 3600000;
    return Math.min(1, Math.max(0, 1 - (end - now) / total));
}

const pad = (n: number) => String(n).padStart(2, '0');

export interface HubRow {
    key: string;
    label: string;
    value: string;
    kind: 'vehicle' | 'shop' | 'home' | 'when' | 'pickup' | 'destination';
}

/** The owner's view after publishing: the quote window, how many offers came in, and what was asked. */
export function WaitingHub({
    closeAt,
    createdAt,
    closed,
    offerCount,
    latestAgo,
    refCode,
    rows,
    services,
    onCompare,
    onExtend,
    extendLabel,
    onCancel,
    onHome,
    busy,
    copy,
    cancelLabel,
    elapsedFrom,
}: {
    closeAt: string | null | undefined;
    createdAt?: string | null;
    closed: boolean;
    offerCount: number;
    /** "2 h ago", or empty when nothing arrived yet. */
    latestAgo: string;
    refCode: string;
    rows: HubRow[];
    services: string[];
    onCompare: () => void;
    /** Without it (a request that has no quote window, like a tow) the countdown block is not shown. */
    onExtend?: () => void;
    extendLabel?: string;
    onCancel: () => void;
    onHome: () => void;
    busy?: boolean;
    /** Other texts for the same screen (a tow says "tow providers", not "technicians and shops"). */
    copy?: { eyebrow?: string; title?: string; sub?: string; privacy?: string; requestTitle?: string; compare?: string; offersReceived?: (count: number) => string; noOffers?: string; reviewing?: string; pill?: string; clockTitle?: string; clockNote?: string };
    cancelLabel?: string;
    /** Without a quote window, the blue card counts up from here (when the request was sent) instead of down to the close. */
    elapsedFrom?: string | null;
}) {
    const { t } = useTranslation();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);
    const showClock = !!onExtend || !!elapsedFrom;
    const { h, m, s } = onExtend
        ? countdownParts(closeAt, now)
        : (() => {
            const since = elapsedFrom ? Date.parse(elapsedFrom) : NaN;
            const secs = Number.isFinite(since) ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
            return { h: Math.floor(secs / 3600), m: Math.floor((secs % 3600) / 60), s: secs % 60 };
        })();
    const icons = { vehicle: Car, shop: Store, home: Home, when: Calendar, pickup: MapPin, destination: Flag } as const;

    return (
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 32, gap: 16, paddingBottom: 40 }}>
            <View>
                <View className="flex-row items-center self-start rounded-full" style={{ gap: 6, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: SC.blueSoft }}>
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: SC.blue }} />
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.3, color: SC.blue }}>{copy?.eyebrow ?? t('scheduledOffers.hub.eyebrow')}</Text>
                </View>
                <Text className="font-outfit-bold" style={{ fontSize: 26, letterSpacing: -0.7, lineHeight: 29, color: SC.text, marginTop: 12 }}>{copy?.title ?? t('scheduledOffers.hub.title')}</Text>
                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: SC.muted, marginTop: 6 }}>{copy?.sub ?? t('scheduledOffers.hub.sub')}</Text>
            </View>

            {showClock ? (
                <LinearGradient colors={['#2F6BFF', '#1E56E3', '#0B2A8E', '#061A66']} locations={[0, 0.38, 0.82, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ borderRadius: 22, padding: 18, paddingVertical: 20 }}>
                    <View className="flex-row items-center self-start rounded-full" style={{ gap: 7, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.16)' }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: closed ? '#FCA5A5' : '#4ADE80' }} />
                        <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.1, color: '#FFFFFF' }}>{onExtend ? (closed ? t('scheduledOffers.hub.closedPill') : t('scheduledOffers.hub.openPill')) : copy?.pill}</Text>
                    </View>
                    <View className="flex-row items-baseline" style={{ gap: 6, marginTop: 14 }} accessibilityLabel={onExtend ? t('scheduledOffers.windowLeft', { hours: h, minutes: m }) : `${pad(h)}:${pad(m)}:${pad(s)}`}>
                        <Text className="font-outfit-bold" style={{ fontSize: 46, letterSpacing: -1.5, lineHeight: 52, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{onExtend ? `${pad(h)}:${pad(m)}` : h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`}</Text>
                        {onExtend ? <Text className="font-outfit-bold" style={{ fontSize: 20, color: 'rgba(255,255,255,0.85)', fontVariant: ['tabular-nums'] }}>:{pad(s)}</Text> : null}
                    </View>
                    {onExtend ? (
                        <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.9)', marginTop: 4 }}>{t('scheduledOffers.hub.leftNote')}</Text>
                    ) : (
                        <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', gap: 3 }}>
                            {copy?.clockTitle ? <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: '#FFFFFF' }}>{copy.clockTitle}</Text> : null}
                            <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.85)' }}>{copy?.clockNote}</Text>
                        </View>
                    )}
                    {onExtend && !closed ? (
                        <TouchableOpacity onPress={onExtend} disabled={busy} accessibilityRole="button" className="flex-row items-center self-start rounded-full" style={{ gap: 6, marginTop: 16, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.18)', opacity: busy ? 0.6 : 1 }}>
                            <Plus size={15} color="#FFFFFF" strokeWidth={2.6} />
                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#FFFFFF' }}>{extendLabel}</Text>
                        </TouchableOpacity>
                    ) : null}
                </LinearGradient>
            ) : null}

            <View style={{ ...CARD_STYLE, padding: 20, gap: 20, borderWidth: 1.5, borderColor: SC.blue }}>
                <View className="flex-row items-center" style={{ gap: 16 }}>
                    <View className="items-center justify-center" style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: SC.blueSoft }}><CreditCard size={26} color={SC.blue} /></View>
                    <View className="flex-1">
                        {offerCount > 0 ? (
                            <View className="flex-row items-baseline" style={{ gap: 8 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 34, letterSpacing: -1, lineHeight: 38, color: SC.blue }}>{offerCount}</Text>
                                <Text className="font-outfit-bold" style={{ fontSize: 19, lineHeight: 24, color: SC.text }}>{copy?.offersReceived ? copy.offersReceived(offerCount) : t('scheduledOffers.hub.offersReceived', { count: offerCount })}</Text>
                            </View>
                        ) : (
                            <Text className="font-outfit-bold" style={{ fontSize: 19, lineHeight: 24, color: SC.text }}>{copy?.noOffers ?? t('scheduledOffers.hub.noOffers')}</Text>
                        )}
                        <View className="flex-row items-center flex-wrap" style={{ gap: 10, marginTop: 10 }}>
                            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: SC.muted }}>{offerCount > 0 ? t('scheduledOffers.hub.latest') : (copy?.reviewing ?? t('scheduledOffers.hub.reviewing'))}</Text>
                            {offerCount > 0 && latestAgo ? (
                                <View className="flex-row items-center rounded-full" style={{ gap: 5, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: SC.blueSoft }}>
                                    <Clock size={13} color={SC.blue} />
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.blue }}>{latestAgo}</Text>
                                </View>
                            ) : null}
                        </View>
                    </View>
                </View>
                {offerCount > 0 ? (
                    <TouchableOpacity onPress={onCompare} activeOpacity={0.85} accessibilityRole="button">
                        <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, paddingVertical: 17, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 17, color: '#FFFFFF' }}>{copy?.compare ?? t('scheduledOffers.hub.compare')}</Text>
                            <ArrowRight size={16} color="#FFFFFF" strokeWidth={2.4} />
                        </LinearGradient>
                    </TouchableOpacity>
                ) : null}
            </View>

            {/* One card for the whole request: its title and reference on top, then the services and the data, one column each. */}
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: SC.borderSoft }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 17, lineHeight: 22, color: SC.text }}>{copy?.requestTitle ?? t('scheduledOffers.hub.requestTitle')}</Text>
                    <View className="rounded-full" style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: SC.blueSoft }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 13, letterSpacing: 0.4, color: SC.blue }}>{refCode}</Text>
                    </View>
                </View>
                {[
                    ...(services.length > 0 ? [{ key: 'services', Icon: Wrench, label: t('scheduledOffers.hub.servicesRequested'), value: services.join(' · ') }] : []),
                    ...rows.map((r) => ({ key: r.key, Icon: icons[r.kind], label: r.label, value: r.value })),
                ].map(({ key, Icon, label, value }, i, all) => (
                    <View key={key} className="flex-row items-center" style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 12, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: SC.borderSoft }}>
                        <View className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: SC.blueSoft }}><Icon size={17} color={SC.blue} /></View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium" style={{ fontSize: 13, lineHeight: 17, color: SC.muted }}>{label}</Text>
                            <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: SC.text, marginTop: 1 }}>{value}</Text>
                        </View>
                    </View>
                ))}
            </View>

            <View className="flex-row" style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: SC.blueSofter, borderWidth: 1, borderColor: SC.blueSoft }}>
                <ShieldCheck size={18} color={SC.blue} style={{ marginTop: 1 }} />
                <Text className="font-outfit-regular flex-1" style={{ fontSize: 13, lineHeight: 18, color: SC.text }}>{copy?.privacy ?? t('scheduledOffers.hub.privacy')}</Text>
            </View>

            <TouchableOpacity onPress={onHome} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 13, borderRadius: 14, backgroundColor: SC.blueSoft }}>
                <Text className="font-outfit-bold" style={{ fontSize: 15, color: SC.blue }}>{t('scheduledOffers.hub.home')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onCancel} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.red }}>{cancelLabel ?? t('scheduledOffers.cancel.action')}</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}
