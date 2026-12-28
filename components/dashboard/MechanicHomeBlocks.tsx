import { AttentionCards, type AttentionCardData } from '@/components/dashboard/AttentionCard';
import { CloseCircleButton } from '@/components/ui/CloseCircleButton';
import { LinearGradient } from 'expo-linear-gradient';
import { Award, ChevronDown, ChevronRight, PowerOff, Radar, Star, Wallet, Wrench, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';

import type { MechanicStatus } from '@/lib/dao/interfaces';
import { useTranslation } from 'react-i18next';

/** Building blocks of the technician home, following the Mechanic Home design. */
const C = {
    blue: '#1E56E3',
    blueDark: '#0B2A8E',
    blueSoft: '#EAF1FF',
    blueSofter: '#F4F8FF',
    blueIce: '#DCE7FA',
    text: '#0B1530',
    muted: '#6B7490',
    mutedLight: '#8C96AE',
    borderSoft: '#EEF2FA',
    orange: '#F08A1C',
    green: '#10B981',
};

const CARD = {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.borderSoft,
    shadowColor: '#0E2F8A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
} as const;

export function SectionTitle({
    title,
    actionLabel,
    onAction,
    badge,
    collapsed,
    onToggle,
}: {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
    badge?: number;
    /** With `onToggle`, the whole title row collapses/expands the section. */
    collapsed?: boolean;
    onToggle?: () => void;
}) {
    const heading = (
        <View className="flex-row items-center" style={{ gap: 8 }}>
            <Text className="font-outfit-bold" style={{ fontSize: 18, letterSpacing: -0.3, color: C.text }}>{title}</Text>
            {badge != null && badge > 0 && (
                <View className="items-center justify-center rounded-full" style={{ minWidth: 20, height: 20, paddingHorizontal: 6, backgroundColor: C.blueSoft }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: C.blue }}>{badge}</Text>
                </View>
            )}
            {onToggle ? (collapsed ? <ChevronRight size={18} color={C.mutedLight} /> : <ChevronDown size={18} color={C.mutedLight} />) : null}
        </View>
    );
    return (
        <View className="flex-row items-center justify-between" style={{ marginBottom: collapsed ? 0 : 12 }}>
            {onToggle ? (
                <TouchableOpacity onPress={onToggle} activeOpacity={0.7} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: !collapsed }} style={{ flex: 1 }}>
                    {heading}
                </TouchableOpacity>
            ) : heading}
            {actionLabel && onAction && (
                <TouchableOpacity
                    onPress={onAction}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    activeOpacity={0.7}
                    className="flex-row items-center"
                    style={{ gap: 2, minHeight: 36, paddingLeft: 14, paddingRight: 8, borderRadius: 100, backgroundColor: C.blueSoft }}
                >
                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: C.blue }}>{actionLabel}</Text>
                    <ChevronRight size={18} color={C.blue} />
                </TouchableOpacity>
            )}
        </View>
    );
}

const STATUS_STYLE: Record<MechanicStatus, { dot: string; bg: string; fg: string }> = {
    available: { dot: C.green, bg: '#E6F7EF', fg: '#0F8A55' },
    busy: { dot: C.orange, bg: '#FEF4E2', fg: '#B7791F' },
    offline: { dot: C.mutedLight, bg: '#EEF1F6', fg: '#5C6680' },
};

export function AvailabilityCard({
    title,
    liveLabel,
    status,
    options,
    description,
    disabled,
    onChange,
}: {
    title: string;
    liveLabel: string;
    status: MechanicStatus;
    options: { id: MechanicStatus; label: string }[];
    description: string;
    disabled?: boolean;
    onChange: (next: MechanicStatus) => void;
}) {
    const active = STATUS_STYLE[status];
    return (
        <View style={{ ...CARD, padding: 16 }}>
            <View className="flex-row items-center justify-between mb-3">
                <Text className="font-outfit-bold flex-1 pr-2" style={{ fontSize: 15, color: C.text }}>{title}</Text>
                <View className="flex-row items-center rounded-full" style={{ gap: 6, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: active.bg }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: active.dot }} />
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.6, color: active.fg }}>{liveLabel}</Text>
                </View>
            </View>
            <View className="flex-row" style={{ gap: 6, padding: 4, borderRadius: 14, backgroundColor: C.blueSofter }}>
                {options.map((o) => {
                    const on = o.id === status;
                    const s = STATUS_STYLE[o.id];
                    return (
                        <TouchableOpacity
                            key={o.id}
                            onPress={() => onChange(o.id)}
                            disabled={disabled}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            className="flex-1 flex-row items-center justify-center"
                            style={{
                                gap: 6,
                                paddingVertical: 10,
                                borderRadius: 10,
                                backgroundColor: on ? s.bg : 'transparent',
                                borderWidth: on ? 1.5 : 0,
                                borderColor: on ? `${s.fg}33` : 'transparent',
                            }}
                        >
                            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.dot }} />
                            <Text className={on ? 'font-outfit-bold' : 'font-outfit-semibold'} style={{ fontSize: 13, color: on ? s.fg : C.muted }}>{o.label}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
            <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: C.muted, marginTop: 11 }}>{description}</Text>
        </View>
    );
}

/** A stat tile: icon chip, big number, label; `children` sits under the number (the rating stars). */
function MiniStat({ icon, accent, label, value, sub, children, onPress }: { icon: ReactNode; accent: string; label: string; value: string; sub?: string; children?: ReactNode; onPress?: () => void }) {
    const Wrapper = onPress ? TouchableOpacity : View;
    return (
        <Wrapper
            {...(onPress ? { onPress, activeOpacity: 0.8, accessibilityRole: 'button' as const } : {})}
            className="flex-1 flex-row"
            style={{ ...CARD, padding: 14, gap: 10, minWidth: 0 }}
        >
            <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: `${accent}1F` }}>{icon}</View>
            {/* Label and number share one column, so the number lines up with the label, not with the icon. */}
            <View className="flex-1" style={{ minWidth: 0 }}>
                <Text className="font-outfit-semibold" style={{ fontSize: 14, lineHeight: 20, color: C.muted, marginTop: 7 }} numberOfLines={1}>{label}</Text>
                <View className="flex-row items-baseline" style={{ gap: 6, marginTop: 6 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: value.length > 6 ? 18 : 30, letterSpacing: -0.9, lineHeight: 34, color: value.length > 6 ? C.muted : C.text }} numberOfLines={1}>{value}</Text>
                    {sub ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.muted }} numberOfLines={1}>({sub})</Text> : null}
                </View>
                {children}
            </View>
            {onPress ? <ChevronRight size={18} color={C.mutedLight} style={{ alignSelf: 'center' }} /> : null}
        </Wrapper>
    );
}

/** What to say (and do) while nothing has been earned today: a nudge to be ready for the next request. */
export type EarnNudge = {
    /** The status line (first page). Omitted: the strip is only tips. */
    text?: string;
    /** The small label above the line (like a tip's), and the icon in its tile. */
    label?: string;
    icon?: LucideIcon;
    /** Green and pulsing: the technician is listening for requests right now. */
    live?: boolean;
    /** A one-tap way to get going (e.g. go Available); the pill then reads as a button. */
    cta?: string;
    onPress?: () => void;
    /** Short tips that follow the status line, swiped (or moving on by themselves) inside the same strip. */
    tips?: { key: string; icon: LucideIcon; label: string; text: string; /** A pill under the text that says what the tap does (e.g. "Request a video call"). */ cta?: string; /** The tip's key figure ("12 recalls", "Dec 4"), as a badge on the label line. */ figure?: string; onPress?: () => void; /** "Not now": hides this tip for a few days. */ onDismiss?: () => void }[];
};

/** A pulsing dot: someone is on the lookout. */
function LiveDot() {
    const pulse = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return (
        <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#4ADE80', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.6] }) }] }} />
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#4ADE80' }} />
        </View>
    );
}

/**
 * While nothing has been earned today: the status line (go online, or on the lookout) and, after it, a few tips for getting the first
 * job. Same format as the tips of the work screen: one page at a time, swiped or moving on by itself, with dots.
 */
/**
 * A tap, and only a tap, inside a page that swipes. On the first or last page a left/right drag has nowhere to scroll to, so the scroll view
 * lets go of it and the touch ended up as a press on the tip (a swipe opened its link). A finger that moved is not a tap.
 */
function TapPage({ onTap, style, children, testID, accessibilityLabel }: { onTap: () => void; style?: object; children: ReactNode; testID?: string; accessibilityLabel?: string }) {
    const start = useRef<{ x: number; y: number } | null>(null);
    // Pressed look kept in state, with a plain style object: NativeWind drops a style *function* on a Pressable, and the page then lost its
    // width and its row (the icon over the chevron, no text).
    const [pressed, setPressed] = useState(false);
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            onPressIn={(e) => { start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; setPressed(true); }}
            onPressOut={() => setPressed(false)}
            onPress={(e) => {
                const from = start.current;
                if (from && (Math.abs(e.nativeEvent.pageX - from.x) > 8 || Math.abs(e.nativeEvent.pageY - from.y) > 8)) return;
                onTap();
            }}
            style={[style, { opacity: pressed ? 0.8 : 1 }]}
        >
            {children}
        </Pressable>
    );
}

export function EarnNudgeStrip({ nudge, soft }: { nudge: EarnNudge; /** The soft blue of the owner's vehicle card (tint and thin line) instead of white, the icon on white. */ soft?: boolean }) {
    const { t } = useTranslation();
    const tips = nudge.tips ?? [];
    const hasStatus = !!nudge.text;
    const pages = (hasStatus ? 1 : 0) + tips.length;
    const [index, setIndex] = useState(0);
    const [width, setWidth] = useState(0);
    const scroller = useRef<ScrollView>(null);
    const goTo = useCallback((i: number) => scroller.current?.scrollTo({ x: i * width, animated: true }), [width]);
    useEffect(() => {
        if (pages < 2 || width <= 0) return undefined;
        const timer = setInterval(() => {
            const next = (index + 1) % pages;
            goTo(next);
            setIndex(next);
        }, 6000);
        return () => clearInterval(timer);
    }, [index, width, goTo, pages]);
    const onSwipeEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (width > 0) setIndex(Math.max(0, Math.min(pages - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
    };
    // The status page is one more page of the same kind as the tips (same layout, same tap-only link, same chevron): an icon in its tile, a
    // small label and the line, green and live when listening for requests, amber when offline.
    const StatusIcon = nudge.icon ?? (nudge.live ? Radar : PowerOff);
    const statusTone = nudge.live ? { bg: '#E7F8EF', fg: '#15803D', label: '#15803D' } : { bg: '#FEF3C7', fg: '#B45309', label: '#B45309' };
    type Page = { key: string; icon: LucideIcon; tone: { bg: string; fg: string; label: string }; label?: string; text: string; cta?: string; figure?: string; live?: boolean; onPress?: () => void; onDismiss?: () => void; testID?: string; a11y?: string };
    const pageList: Page[] = [
        ...(hasStatus ? [{ key: 'status', icon: StatusIcon, tone: statusTone, label: nudge.label, text: nudge.text as string, live: nudge.live, onPress: nudge.onPress, testID: 'earn-nudge-action', a11y: nudge.cta }] : []),
        ...tips.map((tip) => ({ key: tip.key, icon: tip.icon, tone: { bg: C.blueSoft, fg: C.blue, label: C.blue }, label: tip.label, text: tip.text, cta: tip.cta, figure: tip.figure, onPress: tip.onPress, onDismiss: tip.onDismiss })),
    ];
    // After every hook (an early return above them changes the hook count between renders).
    if (pages === 0) return null;
    return (
        <View style={{ paddingTop: 14, paddingBottom: pages > 1 ? 12 : 14, borderRadius: 20, backgroundColor: soft ? '#F4F8FF' : '#FFFFFF', borderWidth: 1, borderColor: soft ? '#DCE8FF' : C.borderSoft, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }} testID="earn-nudge">
            <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
                {/* Pages of different heights share the tallest one's room; each sits in the middle of it, so a short tip does not hang from the top. */}
                <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onSwipeEnd} scrollEventThrottle={16} bounces={false} scrollEnabled={pages > 1} contentContainerStyle={{ alignItems: 'center' }}>
                    {pageList.map(({ key, icon: Icon, tone, label, text, cta, live, onPress, onDismiss, testID, a11y }) => {
                        // Layout written out (not a className): a Pressable with a style function does not take NativeWind's row, and the text ran off the page.
                        // A page reads top to bottom: the icon next to its label, the sentence at the full width of the card, the button at the bottom right.
                        const pageStyle = { width: width || undefined, flexDirection: 'column' as const, alignItems: 'stretch' as const, paddingHorizontal: 14, gap: 8, minHeight: 48 };
                        const body = (
                            <>
                                <View className="flex-row items-center" style={{ gap: 8, paddingRight: onDismiss ? 40 : 0 }}>
                                    <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: soft ? '#FFFFFF' : tone.bg }}>
                                        <Icon size={16} color={tone.fg} />
                                        {live ? <View style={{ position: 'absolute', top: -3, right: -3 }}><LiveDot /></View> : null}
                                    </View>
                                    {label ? <Text className="font-outfit-bold uppercase flex-shrink" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: tone.label }}>{label}</Text> : null}
                                </View>
                                <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: C.text }} numberOfLines={3}>{text}</Text>
                                {cta ? (
                                    <View className="flex-row items-center self-end" style={{ gap: 4, minHeight: 32, paddingLeft: 14, paddingRight: 10, borderRadius: 100, backgroundColor: C.blue }}>
                                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#FFFFFF' }}>{cta}</Text>
                                        <ChevronRight size={16} color="#FFFFFF" />
                                    </View>
                                ) : null}
                                {onDismiss ? (
                                    <CloseCircleButton onPress={onDismiss} accessibilityLabel={t('a11y.notNow')} testID={`tip-dismiss-${key}`} size={28} style={{ position: 'absolute', top: 0, right: 8 }} />
                                ) : null}
                            </>
                        );
                        // A page with a link opens it on a tap only (a swipe never does); one without is just a page.
                        // The layout lives on an inner View: on Android a Pressable whose style is a function dropped the padding, gap and wrapping of its className/style.
                        return onPress ? (
                            <TapPage key={key} onTap={onPress} testID={testID} accessibilityLabel={a11y} style={{ width: pageStyle.width }}>
                                <View style={pageStyle}>{body}</View>
                            </TapPage>
                        ) : (
                            <View key={key} style={pageStyle}>{body}</View>
                        );
                    })}
                </ScrollView>
            </View>
            {pages > 1 ? (
                <View className="flex-row self-center" style={{ gap: 5, marginTop: 10 }}>
                    {Array.from({ length: pages }, (_, i) => (
                        <TouchableOpacity key={i} onPress={() => { setIndex(i); goTo(i); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${i + 1} / ${pages}`}>
                            <View style={{ width: i === index ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? C.blue : '#D5DCEB' }} />
                        </TouchableOpacity>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

/** A soft pulsing bar where a number is about to appear (instead of a dash that reads like an error). */
function LoadingBar({ width = 132, height = 34 }: { width?: number; height?: number }) {
    const pulse = useRef(new Animated.Value(0.35)).current;
    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 0.75, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
                Animated.timing(pulse, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return <Animated.View style={{ width, height, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.45)', opacity: pulse }} testID="today-loading" />;
}

/** Earned today as a hero amount plus two stat tiles (jobs done, rating). */
export function TodayBlock({
    earnedLabel,
    earned,
    footer,
    jobsLabel,
    jobs,
    ratingLabel,
    rating,
    ratingSub,
    onRatingPress,
    second,
}: {
    earnedLabel: string;
    /** `null` while it is loading: a pulsing bar shows instead of the amount. */
    earned: string | null;
    footer?: ReactNode;
    jobsLabel: string;
    jobs: string;
    ratingLabel: string;
    rating: string;
    ratingSub?: string;
    /** Tapping the rating tile: open the ratings behind it. */
    onRatingPress?: () => void;
    /** A figure of its own in the place of the rating tile (a tow provider has no technician rating). */
    second?: { icon: ReactNode; accent: string; label: string; value: string; sub?: string; onPress?: () => void };
}) {
    const stars = Number.parseFloat(rating);
    const hasStars = Number.isFinite(stars);
    return (
        <View style={{ gap: 12 }}>
            <LinearGradient
                colors={['#2F6BFF', '#1E56E3', '#0B2A8E']}
                locations={[0, 0.5, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={{ borderRadius: 22, padding: 18, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.22, shadowRadius: 14, elevation: 4 }}
            >
                <View className="flex-row" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                        <Wallet size={20} color="#FFFFFF" />
                    </View>
                    {/* The amount and the payout note sit in the label's column, under it, not under the icon. */}
                    <View className="flex-1" style={{ minWidth: 0 }}>
                        <Text className="font-outfit-semibold" style={{ fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.88)', marginTop: 9 }}>{earnedLabel}</Text>
                        {earned === null ? (
                            <View style={{ height: 48, marginTop: 4, justifyContent: 'center' }}><LoadingBar /></View>
                        ) : (
                            <Text className="font-outfit-bold" style={{ fontSize: 42, letterSpacing: -1.4, lineHeight: 48, color: '#FFFFFF', marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{earned}</Text>
                        )}
                        {footer ? (
                            <View className="self-start" style={{ marginTop: 10, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' }}>
                                {footer}
                            </View>
                        ) : null}
                    </View>
                </View>
            </LinearGradient>
            <View className="flex-row" style={{ gap: 12 }}>
                <MiniStat icon={<Wrench size={18} color={C.blue} />} accent={C.blue} label={jobsLabel} value={jobs} />
                {second ? (
                    <MiniStat icon={second.icon} accent={second.accent} label={second.label} value={second.value} sub={second.sub} onPress={second.onPress} />
                ) : (
                <MiniStat icon={<Star size={18} color={C.orange} fill={C.orange} />} accent={C.orange} label={ratingLabel} value={rating} sub={ratingSub} onPress={onRatingPress}>
                    {hasStars ? (
                        <View className="flex-row" style={{ gap: 2, marginTop: 8 }}>
                            {[1, 2, 3, 4, 5].map((n) => (
                                <Star key={n} size={14} color={n <= Math.round(stars) ? C.orange : C.blueIce} fill={n <= Math.round(stars) ? C.orange : 'transparent'} />
                            ))}
                        </View>
                    ) : null}
                </MiniStat>
                )}
            </View>
        </View>
    );
}

/** This week's net earnings per day (Monday first). */
export function WeeklyEarnings({
    label,
    total,
    days,
    todayIdx,
    dayLabels,
    footerLabel,
    footerValue,
}: {
    label: string;
    total: string;
    days: number[];
    todayIdx: number;
    dayLabels: string[];
    footerLabel?: string;
    footerValue?: string;
}) {
    const max = Math.max(1, ...days);
    return (
        <View style={{ ...CARD, padding: 16 }}>
            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: C.muted }}>{label}</Text>
            <Text className="font-outfit-bold" style={{ fontSize: 26, letterSpacing: -0.7, color: C.text, marginTop: 4 }} numberOfLines={1}>{total}</Text>
            <View className="flex-row items-end" style={{ gap: 8, height: 84, marginTop: 14 }}>
                {days.map((v, i) => (
                    <View key={i} className="flex-1 items-center justify-end" style={{ height: '100%' }}>
                        <View
                            style={{
                                width: '100%',
                                height: Math.max(4, Math.round((v / max) * 62)),
                                borderRadius: 6,
                                backgroundColor: i === todayIdx ? C.blue : v ? C.blueIce : C.borderSoft,
                            }}
                        />
                        <Text className={i === todayIdx ? 'font-outfit-bold' : 'font-outfit-semibold'} style={{ fontSize: 13, marginTop: 6, color: i === todayIdx ? C.blue : C.mutedLight }}>
                            {dayLabels[i]}
                        </Text>
                    </View>
                ))}
            </View>
            {footerLabel && footerValue ? (
                <View className="flex-row justify-between" style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.borderSoft }}>
                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.muted }}>{footerLabel}</Text>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: C.text }}>{footerValue}</Text>
                </View>
            ) : null}
        </View>
    );
}

/**
 * Immediate / Scheduled / Video segmented control, each with its request count.
 * The tabs share the whole width equally: two or three fill the row (a lone tab is not shown by the screens that use this).
 */
export function RequestTypeTabs<T extends string>({
    tabs,
    selected,
    onSelect,
    slots,
    horizontalInset = 48,
}: {
    /** `alert`: the count stays red while the tab is not selected (it asks for a decision). */
    tabs: { id: T; label: string; count: number; alert?: boolean }[];
    selected: T;
    onSelect: (id: T) => void;
    /** Number of equal parts the row is split into; by default the number of tabs. */
    slots?: number;
    /** Screen width not available to the control (side padding of the screen). */
    horizontalInset?: number;
}) {
    const { width } = useWindowDimensions();
    // The room the control really has: on a tablet the app sits in a column narrower than the window, so the window's width would push the last tab out.
    const [room, setRoom] = useState(0);
    const PAD = 4;
    const GAP = 4;
    const full = room > 0 ? room : width - horizontalInset;
    const parts = Math.max(1, slots ?? tabs.length);
    const tabWidth = Math.floor((full - PAD * 2 - GAP * (parts - 1)) / parts);
    const containerWidth = tabs.length * tabWidth + (tabs.length - 1) * GAP + PAD * 2;
    return (
        <View onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0 && w !== room) setRoom(w); }} style={{ alignSelf: 'stretch' }}>
        <View className="flex-row" style={{ padding: PAD, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.borderSoft, gap: GAP, width: containerWidth, maxWidth: '100%' }} accessibilityRole="tablist">
            {tabs.map((tab) => {
                const on = tab.id === selected;
                return (
                    <TouchableOpacity
                        key={tab.id}
                        onPress={() => onSelect(tab.id)}
                        activeOpacity={0.8}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        className="flex-row items-center justify-center"
                        style={{ width: tabWidth, minHeight: 48, borderRadius: 12, backgroundColor: on ? C.blue : 'transparent', gap: 6, paddingHorizontal: 10 }}
                    >
                        {/* The word shrinks a little before it ever touches the count or the edge (long labels, large text sizes). */}
                        <Text className="font-outfit-bold" style={{ flexShrink: 1, fontSize: 15, color: on ? '#FFFFFF' : C.muted }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>{tab.label}</Text>
                        <View className="items-center justify-center rounded-full" style={{ minWidth: 24, height: 24, paddingHorizontal: 7, backgroundColor: on ? 'rgba(255,255,255,0.24)' : tab.alert ? '#CF6B6B' : C.blueSoft }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: on || tab.alert ? '#FFFFFF' : C.blue }}>{tab.count}</Text>
                        </View>
                    </TouchableOpacity>
                );
            })}
        </View>
        </View>
    );
}

export type AttentionItem = AttentionCardData & {
    /** A setting to take care of (payouts), not something about the jobs: shown only while nothing about the jobs is waiting. */
    setup?: boolean;
    /** Changes when the alert is a new one (e.g. another count), so a hidden alert can return. */
    signature?: string;
};

/** "Needs your attention": one card per thing the technician should act on; several jobs slide inside their card. */
export function AttentionList({ items, hideLabel, onDismiss, restore }: { items: AttentionItem[]; hideLabel?: string; onDismiss?: (item: AttentionItem) => void; restore?: boolean }) {
    return <AttentionCards items={items} hideLabel={hideLabel} onDismiss={onDismiss ? (a) => onDismiss(a as AttentionItem) : undefined} restore={restore} />;
}

/** Blue card inviting the technician to add an ASE certification. */
export function AseCta({ badge, title, subtitle, onPress, icon: Icon = Award, liveDot = true }: { badge: string; title: string; subtitle: string; onPress: () => void; /** The big icon of the card (the certification award by default). */ icon?: LucideIcon; /** The green dot before the badge says "live, now": off where the badge is only a label (partner discounts). */ liveDot?: boolean }) {
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.9}
            accessibilityRole="button"
            style={{ borderRadius: 22, shadowColor: C.blue, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 4, backgroundColor: C.blue }}
        >
            <LinearGradient colors={['#2F6BFF', '#1E56E3', '#0B2A8E', '#061A66']} locations={[0, 0.38, 0.8, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View className="items-center justify-center" style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }}>
                    <Icon size={28} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center self-start rounded-full" style={{ gap: 5, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', marginBottom: 6 }}>
                        {liveDot ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#4ADE80' }} /> : null}
                        <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.1, color: '#FFFFFF' }}>{badge}</Text>
                    </View>
                    <Text className="font-outfit-bold" style={{ fontSize: 16.5, letterSpacing: -0.3, color: '#FFFFFF' }}>{title}</Text>
                    <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.88)', marginTop: 4 }}>{subtitle}</Text>
                </View>
                <View className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 12, backgroundColor: '#FFFFFF' }}>
                    <ChevronRight size={16} color={C.blueDark} />
                </View>
            </LinearGradient>
        </TouchableOpacity>
    );
}
