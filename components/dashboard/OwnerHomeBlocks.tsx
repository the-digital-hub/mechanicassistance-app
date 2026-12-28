import { AttentionCards, type AttentionCardData } from '@/components/dashboard/AttentionCard';
import { VehicleIdsRow } from '@/components/scheduled/ui';
import { LinearGradient } from 'expo-linear-gradient';
import { Calendar, Check, ChevronDown, ChevronRight, Clock, FileText, Gauge, Pencil, Star, Wrench, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { TYPE } from '@/lib/ui/type';
import { KeyboardSheetScroll } from '@/components/ui/KeyboardSheetScroll';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';
import { useTranslation } from 'react-i18next';
import { vehicleName } from '@/lib/vehicle';

/** Building blocks of the vehicle owner home, following the Vehicle Owner Dashboard V2 design. */
const C = {
    blue: '#1E56E3',
    blueDark: '#0B2A8E',
    blueSoft: '#EAF1FF',
    blueSofter: '#F4F8FF',
    text: '#0B1530',
    muted: '#6B7490',
    mutedLight: '#8C96AE',
    borderSoft: '#EEF2FA',
    green: '#10B981',
    greenSoft: '#E7F8F1',
    greenText: '#0E8A5F',
    amberSoft: '#FFF4E0',
    amberText: '#8A5200',
    red: '#CF6B6B',
};

const CARD = {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.borderSoft,
    shadowColor: '#0E2F8A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
} as const;

export function OwnerSectionTitle({
    title,
    badge,
    badgeTone = 'alert',
    actionLabel,
    onAction,
    collapsed,
    onToggle,
}: {
    title: string;
    badge?: number;
    /** `alert`: red, something asks for a decision; `neutral`: a plain count. */
    badgeTone?: 'alert' | 'neutral';
    actionLabel?: string;
    onAction?: () => void;
    /** With `onToggle`, the whole title row collapses/expands the section. */
    collapsed?: boolean;
    onToggle?: () => void;
}) {
    const heading = (
        <View className="flex-row items-center" style={{ gap: 8 }}>
            <Text className="font-outfit-bold" style={{ ...TYPE.section, color: C.text }}>{title}</Text>
            {badge != null && badge > 0 && (
                <View className="items-center justify-center rounded-full" style={{ minWidth: 22, height: 22, paddingHorizontal: 7, backgroundColor: badgeTone === 'neutral' ? C.blueSoft : '#D96B6B' }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: badgeTone === 'neutral' ? C.blue : '#FFFFFF' }}>{badge}</Text>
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
            {actionLabel && onAction ? (
                <TouchableOpacity
                    onPress={onAction}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    activeOpacity={0.7}
                    className="flex-row items-center"
                    style={{ gap: 2, minHeight: 36, paddingLeft: 14, paddingRight: 8, borderRadius: 100, backgroundColor: '#EAF1FF' }}
                >
                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: C.blue }}>{actionLabel}</Text>
                    <ChevronRight size={18} color={C.blue} />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

/** The one big action: opens the service picker. */
export function RequestAssistanceCta({ title, subtitle, onPress }: { title: string; subtitle: string; onPress: () => void }) {
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.9}
            accessibilityRole="button"
            style={{ borderRadius: 24, backgroundColor: C.blue, shadowColor: C.blue, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.32, shadowRadius: 14, elevation: 6 }}
        >
            <LinearGradient colors={['#2F6BFF', '#1E56E3', '#0B2A8E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, minHeight: 128, paddingHorizontal: 20, paddingVertical: 30, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View className="items-center justify-center" style={{ width: 60, height: 60, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                    <Wrench size={30} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-bold" style={{ fontSize: 22, letterSpacing: -0.5, color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
                    <Text className="font-outfit-regular" style={{ fontSize: 15, lineHeight: 19, color: 'rgba(255,255,255,0.88)', marginTop: 3 }}>{subtitle}</Text>
                </View>
                <View className="items-center justify-center" style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#FFFFFF' }}>
                    <ChevronRight size={19} color={C.blueDark} />
                </View>
            </LinearGradient>
        </TouchableOpacity>
    );
}

/** Filter chips for the owner's open requests: "All" plus one per group that has something, each with its count. */
export function RequestFilterChips<T extends string>({ chips, selected, onSelect }: { chips: { id: T; label: string; count: number }[]; selected: T; onSelect: (id: T) => void }) {
    return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12, marginHorizontal: -4 }} contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }} accessibilityRole="tablist">
            {chips.map((chip) => {
                const on = chip.id === selected;
                return (
                    <TouchableOpacity
                        key={chip.id}
                        onPress={() => onSelect(chip.id)}
                        activeOpacity={0.8}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        className="flex-row items-center"
                        style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 100, gap: 8, backgroundColor: on ? C.blue : '#E6EAF2' }}
                        testID={`request-filter-${chip.id}`}
                    >
                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: on ? '#FFFFFF' : '#4A5470' }}>{chip.label}</Text>
                        <View className="items-center justify-center rounded-full" style={{ minWidth: 22, height: 22, paddingHorizontal: 6, backgroundColor: on ? 'rgba(255,255,255,0.24)' : '#FFFFFF' }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: on ? '#FFFFFF' : '#4A5470' }}>{chip.count}</Text>
                        </View>
                    </TouchableOpacity>
                );
            })}
        </ScrollView>
    );
}

export type OwnerAttentionItem = AttentionCardData & {
    /** Changes when the alert is a new one (e.g. another count), so a hidden alert can return. */
    signature?: string;
};

/** What needs the owner's action: one card per alert, each one can be hidden. */
export function OwnerAttentionList({ items, hideLabel, onDismiss, restore }: { items: OwnerAttentionItem[]; hideLabel?: string; onDismiss?: (item: OwnerAttentionItem) => void; restore?: boolean }) {
    return <AttentionCards items={items} hideLabel={hideLabel} onDismiss={onDismiss ? (a) => onDismiss(a as OwnerAttentionItem) : undefined} restore={restore} />;
}

/** Several cards in a row: each is exactly as wide as the room (the next never peeks in), and dots say how many there are. */
export function HorizontalCards({ children }: { children: ReactNode[] }) {
    const [width, setWidth] = useState(0);
    const [page, setPage] = useState(0);
    // Each card's own height: the row is as tall as the card on screen, not as the tallest one, so the dots sit right under it.
    const [heights, setHeights] = useState<Record<number, number>>({});
    const items = Array.isArray(children) ? children : [children];
    const many = items.length > 1;
    const GAP = 12;
    const current = Math.min(page, items.length - 1);
    const rowHeight = many ? heights[current] : undefined;
    return (
        <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
            {width > 0 ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    scrollEnabled={many}
                    snapToInterval={many ? width + GAP : undefined}
                    snapToAlignment="start"
                    disableIntervalMomentum
                    decelerationRate="fast"
                    nestedScrollEnabled
                    onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (width + GAP)))}
                    style={rowHeight ? { height: rowHeight, flexGrow: 0 } : undefined}
                    contentContainerStyle={{ gap: GAP, alignItems: 'flex-start' }}
                >
                    {items.map((c, i) => (
                        <View key={i} style={{ width }} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); setHeights((prev) => (prev[i] === h ? prev : { ...prev, [i]: h })); }}>{c}</View>
                    ))}
                </ScrollView>
            ) : null}
            {many ? (
                <View className="flex-row items-center justify-center" style={{ gap: 6, marginTop: 6 }} testID="request-dots">
                    {items.slice(0, 12).map((_, i) => (
                        <View key={i} style={{ width: i === current ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === current ? C.blue : '#D5DCEB' }} />
                    ))}
                </View>
            ) : null}
        </View>
    );
}

export function UpcomingCard({ title, sub, statusLabel, onPress }: { title: string; sub: string; statusLabel: string; onPress: () => void }) {
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center" style={{ ...CARD, padding: 14, gap: 12 }}>
            <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: C.blueSoft }}>
                <Calendar size={22} color={C.blue} />
            </View>
            <View className="flex-1">
                <Text className="font-outfit-bold" style={{ fontSize: 15, color: C.text }} numberOfLines={1}>{title}</Text>
                <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.muted, marginTop: 2 }} numberOfLines={1}>{sub}</Text>
            </View>
            <View className="rounded-full" style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: C.greenSoft }}>
                <Text className="font-outfit-bold" style={{ fontSize: 13, color: C.greenText }}>{statusLabel}</Text>
            </View>
        </TouchableOpacity>
    );
}

/** The selected vehicle with its mileage strip. */
export function VehicleCareCard({
    name,
    ids,
    canSwitch,
    onSwitch,
    mileageText,
    mileageCta,
    onMileage,
    vaultLabel,
    vaultSub,
    onVault,
}: {
    /** The way into the vehicle's full history. */
    vaultLabel?: string;
    /** A short line under the label. */
    vaultSub?: string;
    onVault?: () => void;
    name: ReactNode;
    /** Plate + VIN badges under the name. */
    ids?: ReactNode;
    canSwitch: boolean;
    onSwitch: () => void;
    mileageText: string;
    mileageCta: string;
    onMileage: () => void;
}) {
    return (
        <View style={{ ...CARD, padding: 14, gap: 12 }}>
            {/* The vehicle: name and ids on white, the switcher as a quiet round button. */}
            <TouchableOpacity onPress={onSwitch} disabled={!canSwitch} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center" style={{ paddingHorizontal: 6, paddingTop: 4, gap: 12 }}>
                <View className="flex-1" style={{ gap: 8 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 19, letterSpacing: -0.3, color: C.text }} numberOfLines={1}>{name}</Text>
                    {ids}
                </View>
                {canSwitch && (
                    <View className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.blueSoft }}>
                        <ChevronDown size={18} color={C.blue} />
                    </View>
                )}
            </TouchableOpacity>
            {/* Mileage: one tinted tile, the action at its end. */}
            <View className="flex-row items-center" style={{ padding: 12, gap: 12, borderRadius: 16, backgroundColor: C.blueSofter, borderWidth: 1, borderColor: '#DCE8FF' }}>
                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFFFFF' }}>
                    <Gauge size={21} color={C.blue} />
                </View>
                <Text className="font-outfit-bold flex-1" style={{ fontSize: 16, color: C.blueDark }} numberOfLines={1}>{mileageText}</Text>
                <TouchableOpacity onPress={onMileage} hitSlop={6} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center" style={{ gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 100, backgroundColor: C.blue }} testID="mileage-badge">
                    <Pencil size={14} color="#FFFFFF" />
                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#FFFFFF' }}>{mileageCta}</Text>
                </TouchableOpacity>
            </View>
            {onVault && vaultLabel ? (
                <TouchableOpacity onPress={onVault} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center" style={{ padding: 12, gap: 12, borderRadius: 16, backgroundColor: C.blueSofter, borderWidth: 1, borderColor: '#DCE8FF' }} testID="vehicle-vault-link">
                    <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFFFFF' }}>
                        <FileText size={21} color={C.blue} />
                    </View>
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 21, color: C.blueDark }}>{vaultLabel}</Text>
                        {vaultSub ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: C.muted }}>{vaultSub}</Text> : null}
                    </View>
                    <ChevronRight size={20} color={C.blue} />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

export type ActivityItem = {
    id: string; title: string; sub: string; amount?: string; onPress?: () => void;
    /** The day of the job, on a line of its own under the vehicle (joined to it, a long vehicle name cut it off). */
    date?: string;
    /** The small label above the title: what kind of job it was. */
    kicker?: string;
    /** The kind of job as an icon (video, scheduled, immediate); a document when none. */
    icon?: LucideIcon;
    /** A third line with one fact about it (e.g. how it was rated), green when done and amber when it still asks something of the person. */
    meta?: { text: string; tone: 'done' | 'todo'; /** With `done`: the stars given, drawn in yellow after the text. */ stars?: number };
};

export function RecentActivityList({ items }: { items: ActivityItem[] }) {
    return (
        <View style={{ ...CARD, overflow: 'hidden' }}>
            {items.map((h, i) => {
                const KindIcon = h.icon ?? FileText;
                return (
                <TouchableOpacity
                    key={h.id}
                    onPress={h.onPress}
                    disabled={!h.onPress}
                    activeOpacity={0.7}
                    className="flex-row items-start"
                    style={{ paddingHorizontal: 14, paddingVertical: 13, gap: 12, borderBottomWidth: i < items.length - 1 ? 1 : 0, borderBottomColor: C.borderSoft }}
                >
                    {/* The icon sits at the top, next to the kicker and the title, not centred against the whole entry. */}
                    <View className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: C.blueSoft }}>
                        <KindIcon size={17} color={C.blue} />
                    </View>
                    <View className="flex-1">
                        {h.kicker ? <Text className="font-outfit-semibold uppercase" style={{ fontSize: 11, lineHeight: 14, letterSpacing: 0.8, color: C.blue }} numberOfLines={1}>{h.kicker}</Text> : null}
                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: C.text, marginTop: h.kicker ? 1 : 0 }} numberOfLines={2}>{h.title}</Text>
                        {h.sub ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.muted, marginTop: 1 }} numberOfLines={1}>{vehicleName(h.sub)}</Text> : null}
                        {h.date ? (
                            <View className="flex-row items-center" style={{ gap: 5, marginTop: 1 }} testID={`recent-date-${h.id}`}>
                                <Calendar size={12} color={C.muted} />
                                <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.muted }} numberOfLines={1}>{h.date}</Text>
                            </View>
                        ) : null}
                        {h.meta ? (
                            <View className="flex-row items-center" style={{ gap: 6, marginTop: 3 }}>
                                {h.meta.tone === 'todo' ? <Clock size={13} color="#8A5A12" /> : null}
                                <Text className="font-outfit-semibold" style={{ fontSize: 13, color: h.meta.tone === 'done' ? C.muted : '#8A5A12' }} numberOfLines={1}>{h.meta.text}</Text>
                                {h.meta.tone === 'done' && h.meta.stars != null ? (
                                    <View className="flex-row" style={{ gap: 1 }} accessibilityLabel={`${h.meta.stars} / 5`}>
                                        {[1, 2, 3, 4, 5].map((n) => (
                                            <Star key={n} size={14} color={n <= h.meta!.stars! ? '#F5A623' : '#D9DEE9'} fill={n <= h.meta!.stars! ? '#F5A623' : 'transparent'} />
                                        ))}
                                    </View>
                                ) : null}
                            </View>
                        ) : null}
                    </View>
                    {h.amount ? <Text className="font-outfit-bold" style={{ fontSize: 17, letterSpacing: -0.2, color: C.text, alignSelf: 'center' }}>{h.amount}</Text> : null}
                </TouchableOpacity>
                );
            })}
        </View>
    );
}

/** Bottom sheet used by the service picker, the vehicle switcher and the mileage editor. */
export function OwnerSheet({ visible, title, subtitle, onClose, children, scrollBody, maxHeightFraction, fixedHeight, fixed }: { visible: boolean; title: string; subtitle?: string; onClose: () => void; children: ReactNode; /** A sheet with a text field or a long list: it fits above the keyboard and its body scrolls. */ scrollBody?: boolean; /** With `scrollBody`: the sheet is never taller than this share of the screen (0.5 = half), instead of nearly all of it. */ maxHeightFraction?: number; /** With `maxHeightFraction`: the sheet is exactly that tall from the first frame, instead of growing as its content arrives (a list that loads would otherwise slide up twice). */ fixedHeight?: boolean; /** With `scrollBody`: what stays pinned under the title while the rest scrolls (e.g. the average and the number of ratings). */ fixed?: ReactNode }) {
    const { t } = useTranslation();
    const { height: windowHeight } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const keyboard = useKeyboardHeight();
    // iOS lifts the sheet with padding; what is left above the keyboard (and under the status bar) is all the sheet can have.
    const room = windowHeight - (Platform.OS === 'ios' ? keyboard : 0) - insets.top - 12;
    const maxHeight = scrollBody ? (maxHeightFraction ? Math.min(room, windowHeight * maxHeightFraction) : room) : undefined;
    // The backdrop fades in and the sheet slides up on their own: with the Modal's own "slide" the dark
    // backdrop rides up with the sheet, which looks abrupt.
    const [mounted, setMounted] = useState(visible);
    const progress = useRef(new Animated.Value(0)).current;
    // Built once, not on every render: the keyboard of a field that takes the focus as the sheet opens re-renders it mid-slide, and animated styles
    // recreated at that moment left the sheet invisible (only its backdrop showed) on the phone.
    const sheetOpacity = useMemo(() => progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), [progress]);
    const sheetShift = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [scrollBody ? windowHeight : 360, 0] }), [progress, scrollBody, windowHeight]);
    useEffect(() => {
        if (visible) {
            setMounted(true);
            Animated.timing(progress, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        } else {
            Animated.timing(progress, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
                if (finished) setMounted(false);
            });
        }
    }, [visible, progress]);

    return (
        <Modal supportedOrientations={MODAL_ORIENTATIONS} visible={mounted} transparent animationType="none" onRequestClose={onClose}>
            {/* Lifted by the keyboard height this component already measures: a KeyboardAvoidingView inside a Modal misses the keyboard that opens
                while the sheet is still sliding in (a field with autoFocus), and the sheet stayed under it. */}
            <View className="flex-1 justify-end" style={{ paddingBottom: Platform.OS === 'ios' ? keyboard : 0 }}>
                <Animated.View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(11,21,48,0.32)', opacity: progress }}>
                    <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={title} />
                </Animated.View>
                <Animated.View
                    style={{
                        backgroundColor: '#FFFFFF',
                        borderTopLeftRadius: 28,
                        borderTopRightRadius: 28,
                        paddingHorizontal: 20,
                        paddingTop: 10,
                        // Android draws the Modal under its navigation buttons: the sheet adds their height. On iOS the home indicator's room
                        // (34) is not needed with the keyboard right under the sheet.
                        paddingBottom: Platform.OS === 'android' ? 18 + insets.bottom : keyboard > 0 ? 14 : 34,
                        ...(fixedHeight && maxHeight ? { height: maxHeight } : { maxHeight }),
                        opacity: sheetOpacity,
                        transform: [{ translateY: sheetShift }],
                    }}
                >
                    <View className="self-center" style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#DCE3F0', marginBottom: 14 }} />
                    <View className="flex-row items-start justify-between" style={{ marginBottom: subtitle ? 4 : 16 }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 22, letterSpacing: -0.4, color: C.text }}>{title}</Text>
                        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('a11y.close')} className="items-center justify-center rounded-full" style={{ width: 28, height: 28, backgroundColor: '#EEF1F6' }}>
                            <X size={15} color="#4B5563" />
                        </TouchableOpacity>
                    </View>
                    {subtitle ? <Text className="font-outfit-regular" style={{ fontSize: 15, color: C.muted, marginBottom: 14 }}>{subtitle}</Text> : null}
                    {scrollBody ? fixed : null}
                    {scrollBody ? <KeyboardSheetScroll style={{ flexShrink: 1 }} resetKey={visible}>{children}</KeyboardSheetScroll> : children}
                </Animated.View>
            </View>
        </Modal>
    );
}

/** One tappable option of a sheet (service type or vehicle). `gradient` is the blue service card. */
export function SheetOption({ icon: Icon, title, subtitle, detail, selected, gradient, onPress }: { icon: LucideIcon; title: ReactNode; subtitle?: string | null; detail?: ReactNode; selected?: boolean; gradient?: boolean; onPress: () => void }) {
    if (gradient) {
        return (
            <TouchableOpacity
                onPress={onPress}
                activeOpacity={0.9}
                accessibilityRole="button"
                style={{ borderRadius: 18, backgroundColor: C.blue, shadowColor: C.blue, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 5 }}
            >
                <LinearGradient colors={['#2F6BFF', '#1E56E3', '#0B2A8E', '#061A66']} locations={[0, 0.38, 0.82, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, paddingVertical: 22, paddingHorizontal: 16, minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <View className="items-center justify-center" style={{ width: 50, height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                        <Icon size={24} color="#FFFFFF" />
                    </View>
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ fontSize: 18, letterSpacing: -0.2, color: '#FFFFFF' }} numberOfLines={1}>{title}</Text>
                        {subtitle ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.88)', marginTop: 2 }}>{subtitle}</Text> : null}
                    </View>
                    <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#FFFFFF' }}>
                        <ChevronRight size={16} color={C.blueDark} />
                    </View>
                </LinearGradient>
            </TouchableOpacity>
        );
    }
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.8}
            accessibilityRole="button"
            className="flex-row items-center"
            style={{ padding: 14, gap: 14, borderRadius: 18, backgroundColor: selected ? C.blueSoft : '#FFFFFF', borderWidth: 1, borderColor: selected ? '#CFDDFB' : C.borderSoft }}
        >
            <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: selected ? '#FFFFFF' : C.blueSoft }}>
                <Icon size={22} color={C.blue} />
            </View>
            <View className="flex-1">
                <Text className="font-outfit-bold" style={{ fontSize: 17, color: C.text }} numberOfLines={1}>{title}</Text>
                {subtitle ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: C.muted, marginTop: 2 }}>{subtitle}</Text> : null}
                {detail}
            </View>
            {selected ? <Check size={18} color={C.blue} /> : <ChevronRight size={18} color={C.mutedLight} />}
        </TouchableOpacity>
    );
}

/**
 * A secondary service of the "Request assistance" sheet (towing, locksmith…): a soft slate row, never an
 * action button of its own colour, so the three main blue cards stay the only thing that shouts.
 */
export function AdditionalServiceRow({ icon: Icon, title, subtitle, badge, onPress, testID }: { icon: ComponentType<{ size?: number; color?: string }>; title: string; subtitle?: string; badge?: string; onPress: () => void; testID?: string }) {
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.8}
            accessibilityRole="button"
            testID={testID}
            className="flex-row items-center"
            style={{ minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, gap: 12, borderRadius: 14, backgroundColor: '#E6EAF2' }}
        >
            <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: '#F4F6FB' }}>
                <Icon size={20} color="#4A5470" />
            </View>
            <View className="flex-1">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#2B3550' }} numberOfLines={1}>{title}</Text>
                    {badge ? (
                        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#DCE8FF' }}>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.eyebrow, color: C.blue }}>{badge}</Text>
                        </View>
                    ) : null}
                </View>
                {subtitle ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 18, color: '#5A6480', marginTop: 1 }} numberOfLines={1}>{subtitle}</Text> : null}
            </View>
            <ChevronRight size={16} color="#8C96AE" />
        </TouchableOpacity>
    );
}

/** Mileage editor: the number the owner types is saved on the vehicle. */
export function MileageField({
    value,
    onChange,
    placeholder,
    saveLabel,
    saving,
    error,
    onSave,
}: {
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    saveLabel: string;
    saving?: boolean;
    error?: string | null;
    onSave: () => void;
}) {
    // The keyboard opens once the sheet has finished sliding in: with autoFocus it rose mid-slide and the sheet was left out of sight under it.
    const input = useRef<TextInput>(null);
    useEffect(() => {
        const id = setTimeout(() => input.current?.focus(), 380);
        return () => clearTimeout(id);
    }, []);
    return (
        <View style={{ gap: 12 }}>
            <TextInput
                ref={input}
                value={value}
                onChangeText={(v) => onChange(v.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder={placeholder}
                placeholderTextColor="#9CA3AF"
                maxLength={7}
                className="font-outfit-medium"
                style={{ height: 52, fontSize: 17, color: C.text, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5, borderColor: '#CFDDFB', backgroundColor: C.blueSofter }}
            />
            {error ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: C.red }}>{error}</Text> : null}
            <TouchableOpacity onPress={onSave} disabled={saving || value.length === 0} activeOpacity={0.85} accessibilityRole="button" style={{ opacity: saving || value.length === 0 ? 0.6 : 1 }}>
                <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, paddingVertical: 15, alignItems: 'center' }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#FFFFFF' }}>{saveLabel}</Text>
                </LinearGradient>
            </TouchableOpacity>
        </View>
    );
}
