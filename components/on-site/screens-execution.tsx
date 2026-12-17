import { parseWorkNotes, serializeWorkNotes } from '@/lib/onsite/workNotes';
import { Ionicons } from '@expo/vector-icons';
import { SlidersHorizontal } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, Animated, Easing, Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { MAP_PROVIDER } from '@/lib/maps/provider';
import { TYPE } from '@/lib/ui/type';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import { openDirections } from '@/lib/maps/directions';
import { DrivingRoute, fetchDrivingRoute } from '@/lib/maps/route';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import { partsRequestDAO, PartsRequest } from '@/lib/dao/PartsRequestDAO';
import { NearbyStore, PARTS_APPROVAL_LIVE, searchNearbyPartsStores, searchStoreByName, sortStores, storeKindsFor, todayHours, savedVehicleSpecs, vehicleDisplayText, vehicleSearchText, vehicleSpecRows, vehicleSpecs } from '@/lib/parts';
import type { VinDecodeResult } from '@/lib/dao/interfaces';
import { suggestParts } from '@/lib/partsCatalog';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { ProofCapture } from './MediaSlot';
import { PartNumberRow } from './PartNumberFinder';
import { StoreDirectionsButton } from './StoreDirectionsButton';
import { DEFAULT_STORES_FILTER, StoresFilter, StoresFilterSheet, storesFilterCount } from './StoresFilterSheet';
import { TipCard, WorkingAnimation } from './WorkingAnimation';
import {
    ActionBar, Body, Card, cardShadow, Checkbox, Eyebrow, InfoRow, Intro, MaintenanceChecklist, NoteInput, OS,
    OnSiteDialog, PrimaryButton, GhostButton, StackedBarContext, Tip, useMaintenanceItems, useServiceTranslation,
} from './ui';

// Parts purchase, "can't resolve" options and the repair itself. All data here is
// simulated — parts catalog, stores and owner approval have no backend yet.

export interface Part {
    id: string;
    label: string;
    price: number | null;
    checked: boolean;
    /** The part number, typed by the technician from the shelf or the store's screen. */
    sku?: string;
}

export interface Store {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    etaMinutes: number;
    distanceMiles: number;
    phone?: string;
}

export interface PartsOrder {
    partsTotal: number;
    parts: Part[];
    store: Store;
    /** Every store chosen (one per kind of shop: the tires at a tire shop, the rest at the parts store); `store` is the first. */
    stores?: Store[];
}

export interface RedirectReason {
    id: string;
    label: string;
    note: string;
}

const STORES: Store[] = [
    { name: "O'Reilly Auto Parts", address: '4820 Riverside Dr, Austin, TX', latitude: 30.2382, longitude: -97.7197, etaMinutes: 9, distanceMiles: 3.1 },
    { name: 'NAPA Auto Parts', address: '1210 Congress Ave, Austin, TX', latitude: 30.2747, longitude: -97.7404, etaMinutes: 14, distanceMiles: 5.4 },
    { name: 'AutoZone', address: '900 E 5th St, Austin, TX', latitude: 30.2650, longitude: -97.7340, etaMinutes: 11, distanceMiles: 4.0 },
];

/** A heading above its card: what the block is, in a line, and what to do in it. */
export function Section({ title, sub, action, iconAction }: { title: string; sub?: string; /** A small pill at the right of the title (same look as "See all vehicles"). */ action?: { label: string; onPress: () => void; testID?: string }; /** A square icon button at the far right, like the filter button of the lists (e.g. switch between list and map). */ iconAction?: { label: string; onPress: () => void; testID?: string; /** How many options are set: the button turns solid blue with the number. */ count?: number } }) {
    return (
        <View className="px-5 mt-6">
            {/* The line under the title stays in the title's column, so it never runs under the button on the right. */}
            <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
                <View className="flex-1">
                    <View className="justify-center" style={{ minHeight: iconAction ? 40 : undefined }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.section, color: OS.text }}>{title}</Text>
                    </View>
                    {sub ? <Text className="font-outfit-regular mt-0.5" style={{ ...TYPE.helper, color: OS.muted }}>{sub}</Text> : null}
                </View>
                {action ? (
                    <TouchableOpacity onPress={action.onPress} accessibilityRole="button" activeOpacity={0.85} testID={action.testID} className="flex-row items-center rounded-full" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 6, marginTop: 2, backgroundColor: OS.blueSoft }}>
                        <Ionicons name="swap-horizontal" size={15} color={OS.blue} />
                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: OS.blue }}>{action.label}</Text>
                    </TouchableOpacity>
                ) : null}
                {iconAction ? (
                    <TouchableOpacity onPress={iconAction.onPress} accessibilityRole="button" accessibilityLabel={iconAction.label} activeOpacity={0.85} testID={iconAction.testID} className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: (iconAction.count ?? 0) > 0 ? OS.blue : OS.blueSoft }}>
                        <SlidersHorizontal size={20} color={(iconAction.count ?? 0) > 0 ? '#FFFFFF' : OS.blue} />
                        {(iconAction.count ?? 0) > 0 ? (
                            <View className="items-center justify-center" style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#CF6B6B', borderWidth: 2, borderColor: '#F4F6FC' }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 15, color: '#FFFFFF' }}>{iconAction.count}</Text>
                            </View>
                        ) : null}
                    </TouchableOpacity>
                ) : null}
            </View>
        </View>
    );
}

/** A green numbered dot: the stop on the map and on its store card. */
function StopPin({ n }: { n: number }) {
    return (
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: OS.green, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}>
            <Text className="font-outfit-bold" style={{ fontSize: 12, color: '#fff' }}>{n}</Text>
        </View>
    );
}

/** The store with Call and Directions (the technician goes there, or went there). */
export function PartsStoreCard({ store, stop }: { store: Store; /** The number of the stop when the parts are bought at more than one store (the same number as its pin on the map). */ stop?: number }) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.buyParts';
    return (
        <Card>
            <View className="px-4 py-3">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                    {stop ? <StopPin n={stop} /> : null}
                    <Text className="flex-1 font-outfit-bold text-[15px]" style={{ color: OS.text }}>{store.name}</Text>
                </View>
                {store.address ? <Text className="font-outfit-regular text-[14px] mt-0.5" style={{ color: OS.muted }}>{store.address}</Text> : null}
                {store.distanceMiles > 0 ? <Text className="font-outfit-semibold text-[13px] mt-1" style={{ color: OS.muted }}>{t(`${k}.milesAway`, { miles: store.distanceMiles })}</Text> : null}
                <View className="flex-row mt-2.5" style={{ gap: 8 }}>
                    <TouchableOpacity
                        onPress={() => void Linking.openURL(store.phone ? `tel:${store.phone.replace(/[^0-9+]/g, '')}` : `https://www.google.com/search?q=${encodeURIComponent(`${store.name} ${store.address} phone`)}`).catch(() => undefined)}
                        accessibilityRole="button"
                        className="flex-row items-center px-3 py-2"
                        style={{ gap: 6, borderRadius: 12, backgroundColor: OS.blueSoft }}
                    >
                        <Ionicons name="call-outline" size={16} color={OS.blue} />
                        <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blue }}>{t(`${k}.call`)}</Text>
                    </TouchableOpacity>
                    <StoreDirectionsButton store={store} />
                </View>
            </View>
        </Card>
    );
}

// ─────────── What was bought: the parts, the store and the total ───────────
export function PartsSummary({ order, onChangeStore }: { order: PartsOrder; /** When given, "Change store" lets the technician fix where the parts were really bought. */ onChangeStore?: (store: Store) => void }) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.buyParts';
    const { store } = order;
    const [editing, setEditing] = React.useState(false);
    const [name, setName] = React.useState(store.name);
    const [address, setAddress] = React.useState(store.address);
    const save = () => {
        if (!name.trim()) return;
        onChangeStore?.({ name: name.trim(), address: address.trim(), latitude: 0, longitude: 0, etaMinutes: 0, distanceMiles: 0 });
        setEditing(false);
    };
    const input = { minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: OS.border, backgroundColor: '#fff', color: OS.text } as const;
    return (
        <>
            <Section title={t(`${k}.summaryParts`)} />
            <Card>
                {order.parts.map((p) => (
                    <View key={p.id} className="flex-row items-center px-4 py-3" style={{ gap: 12, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                        <View className="flex-1">
                            <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{p.label}</Text>
                            {p.sku ? <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{`#${p.sku}`}</Text> : null}
                        </View>
                        <Text className="font-outfit-bold text-[14px]" style={{ color: OS.text }}>{p.price != null ? `$${p.price.toFixed(2)}` : '—'}</Text>
                    </View>
                ))}
                <View className="flex-row justify-between px-4 py-3">
                    <Text className="font-outfit-bold text-base" style={{ color: OS.muted }}>{t(`${k}.total`)}</Text>
                    <Text className="font-outfit-bold text-xl" style={{ color: OS.blueDark }}>{`$${order.partsTotal.toFixed(2)}`}</Text>
                </View>
            </Card>
            <Section title={t(`${k}.summaryStore`)} action={onChangeStore && !editing ? { label: t(`${k}.changeStore`), onPress: () => { setName(store.name); setAddress(store.address); setEditing(true); }, testID: 'change-bought-store' } : undefined} />
            {editing ? (
                <Card>
                    <View className="px-4 py-3" style={{ gap: 10 }}>
                        <TextInput value={name} onChangeText={setName} placeholder={t(`${k}.storeNamePh`)} placeholderTextColor={OS.mutedLight} className="font-outfit-medium text-[15px] px-4" style={input} testID="bought-store-name" />
                        <TextInput value={address} onChangeText={setAddress} placeholder={t(`${k}.storeAddressPh`)} placeholderTextColor={OS.mutedLight} className="font-outfit-medium text-[15px] px-4" style={input} testID="bought-store-address" />
                        <PrimaryButton label={t(`${k}.saveStore`)} onPress={save} disabled={!name.trim()} testID="save-bought-store" />
                    </View>
                </Card>
            ) : (
                <>
                    <PartsStoreCard store={store} />
                    {(order.stores ?? []).slice(1).map((s2) => <View key={`${s2.name}-${s2.address}`} className="mt-3"><PartsStoreCard store={s2} /></View>)}
                </>
            )}
        </>
    );
}

// ─────────── Out buying the parts: the technician left the job and the assistance waits for them ───────────
/**
 * The usual halo circle with one big store icon in a white disc: it floats very gently and a soft ring breathes out, slowly. Nothing else moves.
 * Transform and opacity only.
 */
function PartsRunIcon() {
    const ring = React.useRef(new Animated.Value(0)).current;
    const float = React.useRef(new Animated.Value(0)).current;
    React.useEffect(() => {
        const r = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 2800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
        const f = Animated.loop(Animated.sequence([
            Animated.timing(float, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]));
        r.start();
        f.start();
        return () => { r.stop(); f.stop(); };
    }, [ring, float]);
    return (
        <View className="items-center justify-center" style={{ width: 132, height: 132 }} testID="parts-run-car">
            <View style={{ position: 'absolute', width: 132, height: 132, borderRadius: 66, backgroundColor: '#EAF1FF' }} />
            <Animated.View
                pointerEvents="none"
                style={{ position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 2, borderColor: '#BFD3FA', opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.4] }) }] }}
            />
            <View className="items-center justify-center" style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
                <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [2, -2] }) }] }}>
                    <Ionicons name="storefront" size={52} color={OS.blue} />
                </Animated.View>
            </View>
        </View>
    );
}

export function ScreenPartsRun({ order, onChangeStore, onBack, onDepart, onReturned }: { order: PartsOrder; onChangeStore: (store: Store) => void; /** Starts the repair (and its timer). */ onBack: () => void; /** The technician is out for the parts (shown): the owner is told. */ onDepart?: () => void; /** "I'm back" was tapped: the owner is told. */ onReturned?: () => void }) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.buyParts.run';
    // First "I'm back at the job"; only then the screen that explains the timer, with the one tap that starts it.
    const [back, setBack] = React.useState(false);
    React.useEffect(() => { onDepart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    React.useEffect(() => { if (back) onReturned?.(); }, [back]); // eslint-disable-line react-hooks/exhaustive-deps
    if (back) {
        const kr = 'appointments.onSite.resolve';
        return (
            <>
                <Body>
                    <Intro eyebrow={t(`${kr}.eyebrow`)} title={t(`${k}.readyTitle`)} subtitle={t(`${k}.readySubtitle`)} />
                    {/* The same blue card as the job in progress, with the timer waiting at zero until Start. */}
                    <LinearGradient
                        colors={['#2F6BFF', '#1E56E3', '#0B2A8E']}
                        locations={[0, 0.5, 1]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={{ marginHorizontal: 16, marginTop: 14, borderRadius: 20, padding: 16 }}
                        testID="parts-run-ready"
                    >
                        <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                            <View style={{ gap: 10, flexShrink: 1 }}>
                                <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FBBF24' }} />
                                    <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#FFFFFF' }}>{t(`${k}.readyBadge`)}</Text>
                                </View>
                                <View>
                                    <Text className="font-outfit-bold" style={{ fontSize: 48, lineHeight: 54, letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>00:00</Text>
                                    <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{t(`${kr}.timerLabel`)}</Text>
                                </View>
                            </View>
                            <WorkingAnimation label={t(`${k}.readyBadge`)} size={112} />
                        </View>
                    </LinearGradient>
                    <View style={{ marginHorizontal: 16, marginTop: 14 }}>
                        <TipCard />
                    </View>
                </Body>
                <ActionBar>
                    <PrimaryButton label={t(`${k}.start`)} onPress={onBack} testID="parts-run-start" />
                </ActionBar>
            </>
        );
    }
    return (
        <>
            <Body>
                <View className="items-center" style={{ paddingTop: 32, gap: 18 }} testID="parts-run">
                    <PartsRunIcon />
                    <Text className="font-outfit-bold text-center" style={{ fontSize: 26, lineHeight: 32, color: OS.text }}>{t(`${k}.title`)}</Text>
                    <Text className="font-outfit-regular text-center" style={{ fontSize: 16, lineHeight: 24, color: OS.muted, maxWidth: 320 }}>{t(`${k}.subtitle`)}</Text>
                </View>
                <PartsSummary order={order} onChangeStore={onChangeStore} />
            </Body>
            <ActionBar>
                <PrimaryButton label={t(`${k}.back`)} onPress={() => setBack(true)} testID="parts-run-back" />
            </ActionBar>
        </>
    );
}

// ─────────── Buy parts ───────────
export function ScreenBuyParts({ appointmentId, obdFilled, vehicle, vin, saved, jobLocation, onDone }: { /** Needed for the real owner approval (PARTS_APPROVAL_LIVE). */ appointmentId?: string; obdFilled: boolean; vehicle?: string | null; vin?: string | null; /** What the owner saved with the vehicle (trim, engine, drive...): used before asking the VIN decoder. */ saved?: Parameters<typeof savedVehicleSpecs>[0]; /** Where the job is (the address the technician checked in at): the stores are searched around it. */ jobLocation?: { lat: number; lng: number } | null; onDone: (order: PartsOrder) => void }) {
    const { t, i18n } = useServiceTranslation();
    // While typing the bar is hidden: with the keyboard up it would cover the list the technician is searching.
    const keyboardOpen = useKeyboardOpen();
    const k = 'appointments.onSite.buyParts';
    const suggested = React.useCallback((): Part[] => [
        { id: 'p1', label: t(`${k}.parts.p1`), price: 145, checked: true },
        { id: 'p2', label: t(`${k}.parts.p2`), price: 38, checked: true },
        { id: 'p3', label: t(`${k}.parts.p3`), price: 22, checked: false },
    ], [t]);

    const [parts, setParts] = React.useState<Part[]>(() => (obdFilled ? suggested() : []));
    const [search, setSearch] = React.useState('');
    const [approval, setApproval] = React.useState<'idle' | 'sent' | 'approved'>('idle');
    const [fallbackStore] = React.useState(() => STORES[Math.floor(Math.random() * STORES.length)]);
    // The stores around the technician (Google Places) and the one chosen.
    const [nearby, setNearby] = React.useState<NearbyStore[] | null>(null);
    // One store per kind of shop (a tire shop for the tires, the parts store for the rest): the technician can pick more than one.
    const [storeIds, setStoreIds] = React.useState<string[]>([]);
    const storeId = storeIds[0] ?? null;
    // Once the technician picks a store the list folds into that store (with "Change store"); the pre-picked first one keeps the list open.
    const [picking, setPicking] = React.useState(true);
    const pickStore = (id: string) => {
        const target = nearby?.find((n) => n.id === id);
        if (!target) return;
        const kindOf = (n: NearbyStore) => n.kind ?? 'parts';
        const next = storeIds.includes(id)
            ? storeIds.filter((x) => x !== id)
            // Picking another store of the same kind swaps it in.
            : [...storeIds.filter((x) => { const o = nearby?.find((n) => n.id === x); return !o || kindOf(o) !== kindOf(target); }), id];
        setStoreIds(next);
        // The list folds once every kind of shop the list needs has its store; until then it stays open for the next pick.
        const picked = new Set(next.map((x) => { const o = nearby?.find((n) => n.id === x); return o ? kindOf(o) : 'parts'; }));
        setPicking(next.length === 0 || !neededKinds.every((kd) => picked.has(kd)));
    };
    // How the stores are shown (list or map, closest or open first, hide the closed): the sheet behind the filter button. Starts on the list.
    const [storesFilter, setStoresFilter] = React.useState<StoresFilter>(DEFAULT_STORES_FILTER);
    const [filterOpen, setFilterOpen] = React.useState(false);
    const viewMode = storesFilter.view;
    // Look a store up by name: filters the list as it is typed; when nothing matches it can be searched on Google (one request, on tap).
    const [storeQuery, setStoreQuery] = React.useState('');
    const [lookingUp, setLookingUp] = React.useState(false);
    const matchesQuery = (n: NearbyStore) => {
        const q = storeQuery.trim().toLowerCase();
        return !q || storeIds.includes(n.id) || `${n.name} ${n.address}`.toLowerCase().includes(q);
    };
    const shown = React.useMemo(() => {
        const list = (nearby ?? []).filter((n) => (!storesFilter.onlyOpen || n.openNow !== false) && matchesQuery(n));
        // Up to 5 of each kind of shop, so the tire shops are not crowded out by the parts stores (or the other way round).
        const counts: Record<string, number> = {};
        return sortStores(list, storesFilter.sort).filter((n) => { const kd = n.kind ?? 'parts'; counts[kd] = (counts[kd] ?? 0) + 1; return counts[kd] <= 5; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nearby, storesFilter, storeQuery, storeIds]);
    // Once a kind of shop has its store, the other stores of that kind close (the chosen one stays, to be unticked), so what is left to pick is the other kind.
    const kindOfStore = (n: NearbyStore) => n.kind ?? 'parts';
    const pickedKinds = new Set(storeIds.map((x) => nearby?.find((n) => n.id === x)).filter((n): n is NearbyStore => !!n).map(kindOfStore));
    const listShown = shown.filter((n) => !pickedKinds.has(kindOfStore(n)) || storeIds.includes(n.id));
    // A store the list did not have: asked of Google by name around the job address, and added as the kind still to pick.
    const lookUpStore = async () => {
        const lat = jobLocation?.lat; const lng = jobLocation?.lng;
        if (lat == null || lng == null || !storeQuery.trim()) return;
        setLookingUp(true);
        const kind = (neededKinds.find((kd) => !pickedKinds.has(kd)) ?? neededKinds[0] ?? 'parts') as NearbyStore['kind'];
        const found = (await searchStoreByName(lat, lng, storeQuery)).map((x) => ({ ...x, kind }));
        setNearby((cur) => [...(cur ?? []), ...found.filter((x) => !(cur ?? []).some((c) => c.id === x.id))]);
        setLookingUp(false);
    };
    const [searching, setSearching] = React.useState(false);
    // The kinds of shop the parts on the list need (a tire shop for the tires), and the ones the last search was made for.
    const kindsKey = storeKindsFor(parts.filter((p) => p.checked).map((p) => p.label)).slice().sort().join(',');
    const neededKinds = storeKindsFor(parts.filter((p) => p.checked).map((p) => p.label));
    const [searchedKey, setSearchedKey] = React.useState<string | null>(null);
    const findStores = async () => {
        setSearching(true);
        const kinds = storeKindsFor(parts.filter((p) => p.checked).map((p) => p.label));
        setSearchedKey(kindsKey);
        // Around the job address; the technician's own position only when the job has none.
        const pos = jobLocation ? null : await getCurrentPositionOrNull();
        const lat = jobLocation?.lat ?? pos?.coords.latitude;
        const lng = jobLocation?.lng ?? pos?.coords.longitude;
        const found = lat != null && lng != null ? await searchNearbyPartsStores(lat, lng, kinds) : [];
        // The ones open right now first (that is the one that can sell the part today), then A to Z.
        const sorted = sortStores(found, DEFAULT_STORES_FILTER.sort);
        setNearby(sorted);
        setStoreIds([]); // none is picked for the technician: it is their choice
        setPicking(true);
        setSearching(false);
    };
    // In the order they are visited: the closest first.
    const chosenAll = storeIds.map((x) => nearby?.find((n) => n.id === x)).filter((n): n is NearbyStore => !!n).sort((a, b) => a.distanceMiles - b.distanceMiles);
    const chosen = chosenAll[0] ?? null;
    const toStore = (c: NearbyStore): Store => ({ name: c.name, address: c.address, latitude: c.latitude, longitude: c.longitude, distanceMiles: c.distanceMiles, phone: c.phone, etaMinutes: Math.max(3, Math.round((c.distanceMiles / 25) * 60)) });
    const store: Store = chosen ? toStore(chosen) : fallbackStore;
    const otherStores = chosenAll.slice(1).map(toStore);
    const stops = [store, ...otherStores];
    // The drive from the job to the chosen store, drawn on the approved screen with its time (the estimate on the store stands in while it loads).
    const [route, setRoute] = React.useState<DrivingRoute | null>(null);
    const routeMapRef = React.useRef<MapView | null>(null);
    React.useEffect(() => {
        if (approval !== 'approved' || !jobLocation || !chosen) return;
        let alive = true;
        // One drive that passes through every store, the closest first.
        const last = chosenAll[chosenAll.length - 1];
        void fetchDrivingRoute({ latitude: jobLocation.lat, longitude: jobLocation.lng }, { latitude: last.latitude, longitude: last.longitude }, chosenAll.slice(0, -1).map((c) => ({ latitude: c.latitude, longitude: c.longitude }))).then((r) => { if (alive) setRoute(r); });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [approval, jobLocation?.lat, jobLocation?.lng, storeIds.join(',')]);
    const fitRoute = React.useCallback(() => {
        const coords = [...(jobLocation ? [{ latitude: jobLocation.lat, longitude: jobLocation.lng }] : []), ...stops.map((st) => ({ latitude: st.latitude, longitude: st.longitude })), ...(route?.points ?? [])];
        if (coords.length >= 2) routeMapRef.current?.fitToCoordinates(coords, { edgePadding: { top: 70, right: 40, bottom: 40, left: 40 }, animated: false });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [route, stops.length, store.latitude, store.longitude, jobLocation?.lat, jobLocation?.lng]);
    React.useEffect(() => { if (approval === 'approved') fitRoute(); }, [approval, fitRoute]);
    const vehicleText = vehicleSearchText(vehicle);
    // What the VIN adds to the name: trim, engine, drive. Without it the counter can't tell which brake pads fit.
    const savedSpecs = savedVehicleSpecs(saved);
    const [decoded, setDecoded] = React.useState<VinDecodeResult | null>(null);
    React.useEffect(() => {
        if (!vin || savedSpecs) return;
        let alive = true;
        vehicleDAO.decodeVin(vin).then((r) => alive && r.found && setDecoded(r)).catch(() => undefined);
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [vin, !!savedSpecs]);
    const specs = vehicleSpecs(savedSpecs ?? decoded).join(' · ');
    const specRows = vehicleSpecRows(savedSpecs ?? decoded);
    const setPrice = (id: string, text: string) => {
        withdrawIfPending();
        const cleaned = text.replace(/[^0-9.]/g, '');
        const value = cleaned === '' || Number.isNaN(Number(cleaned)) ? null : Number(cleaned);
        setParts((ps) => ps.map((p) => (p.id === id ? { ...p, price: value } : p)));
    };

    const live = PARTS_APPROVAL_LIVE && !!appointmentId;
    const [request, setRequest] = React.useState<PartsRequest | null>(null);
    const restoredFor = React.useRef<string | null>(null);
    const [sendError, setSendError] = React.useState(false);
    const applyRequest = React.useCallback((r: PartsRequest | null) => {
        setRequest(r);
        if (!r) return;
        if (r.status === 'approved') setApproval('approved');
        else if (r.status === 'pending') setApproval('sent');
        else {
            // Rejected / cancelled / expired: the technician can edit and send again. The list and the store come back as they were sent
            // (once, and only if nothing is picked yet), so "send again" is one tap and not a list to rebuild.
            setApproval('idle');
            if (restoredFor.current !== r.id && r.store) {
                restoredFor.current = r.id;
                setParts((ps) => (ps.some((p) => p.checked) ? ps : r.parts.map((p, i) => ({ id: `again-${i}`, label: p.label, sku: p.partNumber ?? undefined, price: p.price, checked: true }))));
                const back: NearbyStore = { id: `again-${r.id}`, name: r.store.name, address: r.store.address, latitude: r.store.latitude, longitude: r.store.longitude, distanceMiles: 0 };
                setNearby((ns) => ns ?? [back]);
                setStoreIds((ids) => (ids.length > 0 ? ids : [back.id]));
                setPicking(false);
            }
        }
    }, []);
    // Simulation: the owner "approves" after 2 s.
    React.useEffect(() => {
        if (live || approval !== 'sent') return;
        const id = setTimeout(() => setApproval('approved'), 2000);
        return () => clearTimeout(id);
    }, [approval, live]);
    // Live: pick up a request already sent (the app was closed) and poll it while waiting.
    React.useEffect(() => {
        if (!live || !appointmentId) return;
        let alive = true;
        const read = () => partsRequestDAO.getCurrent(appointmentId).then((r) => alive && r && applyRequest(r)).catch(() => undefined);
        void read();
        if (approval !== 'sent') return () => { alive = false; };
        const id = setInterval(read, 5000);
        return () => { alive = false; clearInterval(id); };
    }, [live, appointmentId, approval, applyRequest]);
    // A clock for the "expires in N min" line while the owner has not answered.
    const [nowMs, setNowMs] = React.useState(() => Date.now());
    React.useEffect(() => {
        if (approval !== 'sent') return;
        setNowMs(Date.now());
        const id = setInterval(() => setNowMs(Date.now()), 15000);
        return () => clearInterval(id);
    }, [approval]);
    const sendApproval = async () => {
        if (!live || !appointmentId) { setApproval('sent'); return; }
        setSendError(false);
        setApproval('sent');
        try {
            const items = parts.filter((p) => p.checked);
            const created = await partsRequestDAO.create(appointmentId, {
                parts: items.map((p) => ({ label: p.label, partNumber: p.sku ?? null, price: p.price ?? 0 })),
                store: { name: store.name, address: store.address, latitude: store.latitude, longitude: store.longitude, phone: store.phone ?? null },
                total: partsTotal,
            });
            applyRequest(created);
        } catch {
            setApproval('idle');
            setSendError(true);
        }
    };
    // Editing the list while the owner has not answered withdraws the request.
    const withdrawIfPending = () => {
        if (live && appointmentId && request?.status === 'pending') {
            void partsRequestDAO.cancel(appointmentId, request.id).catch(() => undefined);
            setRequest(null);
            setApproval('idle');
        }
    };

    const toggle = (id: string) => { withdrawIfPending(); setParts((ps) => ps.map((p) => (p.id === id ? { ...p, checked: !p.checked } : p))); };
    const addPart = (text: string) => {
        const label = text.trim();
        if (!label) return;
        withdrawIfPending();
        setParts((ps) => (ps.some((p) => p.label.toLowerCase() === label.toLowerCase()) ? ps : [...ps, { id: `custom-${Date.now()}`, label, price: null, checked: true }]));
        setSearch('');
    };
    const removePart = (id: string) => { withdrawIfPending(); setParts((ps) => ps.filter((p) => p.id !== id)); };
    const addSearched = () => addPart(search);
    // Names for this vehicle that match what is typed, as an address field lists places (those already on the list are left out).
    const suggestions = suggestParts(search, i18n.language).filter((sg) => !parts.some((p) => p.label.toLowerCase() === sg.label.toLowerCase()));
    const partsTotal = parts.filter((p) => p.checked).reduce((s, p) => s + (p.price ?? 0), 0);
    // The owner is asked to pay for what is on the list: every part ticked needs its price before it can be sent.
    const missingPrice = parts.some((p) => p.checked && !((p.price ?? 0) > 0));
    const sendBlocker = !parts.some((p) => p.checked) ? 'needPart' : !chosen ? 'needStore' : missingPrice ? 'needPrice' : null;

    const renderStore = (n: NearbyStore, i: number, list: NearbyStore[]) => {
                            const selected = storeIds.includes(n.id);
                            return (
                                <View key={n.id} className="px-4 py-3" style={i < list.length - 1 ? { borderBottomWidth: 1, borderBottomColor: OS.borderSoft } : undefined}>
                                    <TouchableOpacity onPress={() => pickStore(n.id)} activeOpacity={0.7} accessibilityRole="radio" accessibilityState={{ selected }} className="flex-row items-start gap-3">
                                        <View style={{ marginTop: 1 }}><Checkbox checked={selected} size={20} /></View>
                                        <View className="flex-1">
                                            <Text className="font-outfit-bold text-[15px]" style={{ color: OS.text }}>{n.name}</Text>
                                            {n.kind && n.kind !== 'parts' ? (
                                                <View className="self-start px-2.5 py-0.5 rounded-full mt-1" style={{ backgroundColor: OS.blueSoft }} testID={`store-kind-${n.id}`}>
                                                    <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blueDark }}>{t(`${k}.kind_${n.kind}`)}</Text>
                                                </View>
                                            ) : null}
                                            <Text className="font-outfit-regular text-[14px] mt-0.5" style={{ color: OS.muted }} numberOfLines={2}>{n.address}</Text>
                                            <Text className="font-outfit-semibold text-[13px] mt-1" style={{ color: OS.muted }}>{t(`${k}.milesAway`, { miles: n.distanceMiles })}</Text>
                                            {todayHours(n.hours) ? <Text className="font-outfit-regular text-[13px] mt-0.5" style={{ color: OS.muted }} testID={`store-hours-${n.id}`}>{t(`${k}.todayHours`, { hours: todayHours(n.hours) })}</Text> : null}
                                        </View>
                                    </TouchableOpacity>
                                    <View className="flex-row flex-wrap items-center mt-2.5" style={{ gap: 8, marginLeft: 32 }}>
                                        {n.openNow !== undefined ? (
                                            <View className="flex-row items-center px-3 py-2" style={{ gap: 6, minHeight: 36, borderRadius: 12, backgroundColor: n.openNow ? OS.greenSoft : OS.blueSoft }}>
                                                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: n.openNow ? OS.green : OS.mutedLight }} />
                                                <Text className="font-outfit-bold text-[13px]" style={{ color: n.openNow ? OS.greenDark : OS.muted }}>
                                                    {n.openNow ? t(`${k}.openNow`) : t(`${k}.closed`)}
                                                </Text>
                                            </View>
                                        ) : null}
                                        <StoreDirectionsButton store={n} />
                                        <TouchableOpacity
                                            onPress={() => void Linking.openURL(n.phone ? `tel:${n.phone.replace(/[^0-9+]/g, '')}` : `https://www.google.com/search?q=${encodeURIComponent(`${n.name} ${n.address} phone`)}`).catch(() => undefined)}
                                            accessibilityRole="button"
                                            className="flex-row items-center px-3 py-2"
                                            style={{ gap: 6, minHeight: 36, borderRadius: 12, backgroundColor: OS.blueSoft }}
                                        >
                                            <Ionicons name="call-outline" size={16} color={OS.blue} />
                                            <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blue }}>{t(`${k}.call`)}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
    };

    // Approved: the list and the search are done with. One screen says "go get them" with the store (Call / Directions) and what to buy.
    // The owner has not answered yet: a screen of its own (a greyed-out button at the foot of the form read as a frozen app).
    if (approval === 'sent') {
        const minutesLeft = live && request?.expiresAt ? Math.max(0, Math.ceil((Date.parse(request.expiresAt) - nowMs) / 60000)) : null;
        // What was sent comes from the request itself (the screen can be reopened after the app was closed, with no local list).
        const sentRows = request?.parts?.length
            ? request.parts.map((p) => ({ label: p.label, sku: p.partNumber ?? undefined, price: p.price as number | null }))
            : parts.filter((p) => p.checked).map((p) => ({ label: p.label, sku: p.sku, price: p.price }));
        const sentTotal = request ? request.total : partsTotal;
        const sentStore = request?.store ?? store;
        const created = request?.createdAt ? Date.parse(request.createdAt) : NaN;
        const expires = request?.expiresAt ? Date.parse(request.expiresAt) : NaN;
        const leftFraction = Number.isFinite(created) && Number.isFinite(expires) && expires > created
            ? Math.min(1, Math.max(0, (expires - nowMs) / (expires - created)))
            : null;
        const steps: { key: string; state: 'done' | 'active' | 'todo' }[] = [
            { key: 'waitingStepSent', state: 'done' },
            { key: 'waitingStepReview', state: 'active' },
            { key: 'waitingStepBuy', state: 'todo' },
        ];
        return (
            <>
                <Body>
                    <Intro eyebrow={t(`${k}.waitingEyebrow`)} title={t(`${k}.waitingTitle`)} subtitle={t(`${k}.waitingSub`)} />
                    {/* The same strong blue card as the job in progress, so the waiting state stands out from the white cards below. */}
                    <LinearGradient
                        colors={['#2F6BFF', '#1E56E3', '#0B2A8E']}
                        locations={[0, 0.5, 1]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={{ marginHorizontal: 16, marginTop: 14, borderRadius: 20, padding: 18 }}
                        testID="parts-waiting"
                    >
                        <View className="flex-row items-center" style={{ gap: 14 }}>
                            <View className="items-center justify-center" style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                                <ActivityIndicator size="large" color="#FFFFFF" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: '#FFFFFF' }}>{t(`${k}.waitingCardTitle`)}</Text>
                                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.85)', marginTop: 3 }}>{t(`${k}.waitingCardSub`)}</Text>
                            </View>
                        </View>
                        <View className="flex-row items-center justify-between" style={{ marginTop: 18 }}>
                            {steps.map((st, i) => (
                                <React.Fragment key={st.key}>
                                    {i > 0 ? <View style={{ flex: 1, height: 2, marginHorizontal: 6, marginBottom: 18, backgroundColor: steps[i - 1].state === 'done' ? '#FFFFFF' : 'rgba(255,255,255,0.3)' }} /> : null}
                                    <View className="items-center" style={{ width: 82 }}>
                                        <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: st.state === 'todo' ? 'rgba(255,255,255,0.22)' : '#FFFFFF' }}>
                                            {st.state === 'done'
                                                ? <Ionicons name="checkmark" size={17} color={OS.blue} />
                                                : <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: st.state === 'active' ? '#F59E0B' : 'rgba(255,255,255,0.7)' }} />}
                                        </View>
                                        <Text className="font-outfit-semibold text-center" style={{ ...TYPE.caption, color: st.state === 'todo' ? 'rgba(255,255,255,0.7)' : '#FFFFFF', marginTop: 6 }}>{t(`${k}.${st.key}`)}</Text>
                                    </View>
                                </React.Fragment>
                            ))}
                        </View>
                        {minutesLeft !== null ? (
                            <View style={{ marginTop: 6 }} testID="parts-waiting-left-wrap">
                                {leftFraction !== null ? (
                                    <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                                        <View style={{ height: 6, borderRadius: 3, width: `${Math.round(leftFraction * 100)}%`, backgroundColor: '#FFFFFF' }} />
                                    </View>
                                ) : null}
                                <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: '#FFFFFF', marginTop: 8 }} testID="parts-waiting-left">{t(`${k}.waitingLeft`, { count: minutesLeft })}</Text>
                            </View>
                        ) : null}
                    </LinearGradient>
                    <Section title={t(`${k}.waitingSent`)} />
                    <Card>
                        <View className="flex-row items-center px-4 py-3" style={{ gap: 12, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }} testID="parts-waiting-store">
                            <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: OS.blueSoft }}>
                                <Ionicons name="storefront-outline" size={18} color={OS.blue} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.text }} numberOfLines={1}>{sentStore.name}</Text>
                                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }} numberOfLines={1}>{sentStore.address}</Text>
                            </View>
                        </View>
                        {sentRows.map((p, i) => (
                            <View key={`${p.label}-${i}`} className="flex-row items-center px-4 py-3" style={{ gap: 12, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                                <View style={{ flex: 1 }}>
                                    <Text className="font-outfit-semibold" style={{ ...TYPE.option, color: OS.text }}>{p.label}</Text>
                                    {p.sku ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.mutedLight }}>{p.sku}</Text> : null}
                                </View>
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.text }}>{p.price != null ? `$${p.price.toFixed(2)}` : '—'}</Text>
                            </View>
                        ))}
                        <View className="flex-row items-center justify-between px-4 py-3.5" style={{ backgroundColor: OS.blueSofter, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.muted }}>{t(`${k}.total`)}</Text>
                            <Text className="font-outfit-bold text-xl" style={{ color: OS.blueDark }}>{`$${sentTotal.toFixed(2)}`}</Text>
                        </View>
                    </Card>
                    <Tip tone="orange">{t(`${k}.waitingTip`)}</Tip>
                </Body>
                <ActionBar>
                    <GhostButton flex label={t(`${k}.waitingEdit`)} onPress={() => { if (live && request?.status === 'pending') withdrawIfPending(); else setApproval('idle'); }} />
                </ActionBar>
            </>
        );
    }

    if (approval === 'approved') {
        const chosen = parts.filter((p) => p.checked);
        return (
            <>
                <Body>
                    <View className="px-5 pt-4"><Eyebrow>{t(`${k}.goEyebrow`)}</Eyebrow></View>
                    {/* Same card as "You're on the way" (soft gradient, badge, big title, grey line), in green. */}
                    <View className="mx-4 mt-3.5" style={{ ...cardShadow, borderRadius: 22, borderWidth: 0, backgroundColor: '#F0FBF6' }}>
                    <LinearGradient
                        colors={['#F0FBF6', '#E1F6EC']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={{ borderRadius: 22, padding: 18, borderWidth: 1, borderColor: '#CBEBDC' }}
                        testID="parts-approved-card"
                    >
                        <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: 'rgba(16,185,129,0.14)' }}>
                            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: OS.green }} />
                            <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: OS.greenDark }}>{t(`${k}.approvedBadge`)}</Text>
                        </View>
                        <Text className="font-outfit-bold" style={{ fontSize: 26, lineHeight: 31, letterSpacing: -0.7, color: '#0B6B43', marginTop: 12 }}>{t(`${k}.approved`)}</Text>
                        <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490', marginTop: 6 }}>{t(`${k}.approvedPayment`)}</Text>
                    </LinearGradient>
                    </View>
                    <Section title={t(`${k}.buyAt`)} />
                    <View className="overflow-hidden mx-4 mt-3.5" style={{ height: 240, borderRadius: 14 }}>
                        <MapView
                            ref={routeMapRef}
                            onMapReady={fitRoute}
                            provider={MAP_PROVIDER}
                            style={{ width: '100%', height: '100%' }}
                            scrollEnabled={false}
                            zoomEnabled={false}
                            rotateEnabled={false}
                            pitchEnabled={false}
                            initialRegion={{
                                latitude: jobLocation ? (jobLocation.lat + store.latitude) / 2 : store.latitude,
                                longitude: jobLocation ? (jobLocation.lng + store.longitude) / 2 : store.longitude,
                                latitudeDelta: Math.max(0.02, jobLocation ? Math.abs(jobLocation.lat - store.latitude) * 2.4 : 0),
                                longitudeDelta: Math.max(0.02, jobLocation ? Math.abs(jobLocation.lng - store.longitude) * 2.4 : 0),
                            }}
                        >
                            {route && route.points.length > 1 ? <Polyline coordinates={route.points} strokeColor={OS.blue} strokeWidth={5} /> : null}
                            {jobLocation ? <Marker coordinate={{ latitude: jobLocation.lat, longitude: jobLocation.lng }} title={t(`${k}.jobHere`)} pinColor="#2B66F8" /> : null}
                            {stops.length > 1
                                ? stops.map((st, i) => (
                                    <Marker key={`${st.name}-${i}`} coordinate={{ latitude: st.latitude, longitude: st.longitude }} title={st.name} anchor={{ x: 0.5, y: 0.5 }}><StopPin n={i + 1} /></Marker>
                                ))
                                : <Marker coordinate={{ latitude: store.latitude, longitude: store.longitude }} title={store.name} pinColor="#1FA971" />}
                        </MapView>
                        {/* How long the drive is, big, over the map: the one number the technician looks for here. */}
                        <View pointerEvents="none" className="absolute" style={{ left: 10, top: 10, borderRadius: 14, backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 8, shadowColor: '#0E2F8A', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 }} testID="parts-route-eta">
                            <Text className="font-outfit-bold" style={{ fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: OS.blueDark }}>{t(`${k}.routeMinutes`, { minutes: route?.minutes ?? store.etaMinutes })}</Text>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.caption, color: OS.muted }}>{t(stops.length > 1 ? `${k}.routeSubStops` : `${k}.routeSub`, { miles: route?.miles ?? store.distanceMiles, count: stops.length })}</Text>
                        </View>
                        <TouchableOpacity
                            testID="parts-store-map"
                            accessibilityRole="button"
                            accessibilityLabel={t(`${k}.openInMaps`)}
                            activeOpacity={0.85}
                            onPress={() => (stops.length > 1 && jobLocation
                                ? void Linking.openURL(`https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${jobLocation.lat},${jobLocation.lng}&destination=${stops[stops.length - 1].latitude},${stops[stops.length - 1].longitude}&waypoints=${stops.slice(0, -1).map((st) => `${st.latitude},${st.longitude}`).join('%7C')}`).catch(() => undefined)
                                : void openDirections({ address: store.address, lat: store.latitude, lng: store.longitude }, t('appointments.detail.info.mapsFailed')))}
                            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                        />
                        <View pointerEvents="none" className="absolute flex-row items-center" style={{ right: 10, bottom: 10, gap: 6, borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 6 }}>
                            <Ionicons name="open-outline" size={14} color={OS.blue} />
                            <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blue }}>{t(`${k}.openInMaps`)}</Text>
                        </View>
                    </View>
                    {stops.map((st, i) => <View key={`${st.name}-${i}`} className="mt-3"><PartsStoreCard store={st} stop={stops.length > 1 ? i + 1 : undefined} /></View>)}
                    <Section title={t(`${k}.partsToBuy`)} />
                    <Card>
                        {chosen.map((p) => (
                            <View key={p.id} className="flex-row items-center px-4 py-3" style={{ gap: 12, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                                <View className="flex-1">
                                    <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{p.label}</Text>
                                    {p.sku ? <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{`#${p.sku}`}</Text> : null}
                                </View>
                                <Text className="font-outfit-bold text-[14px]" style={{ color: OS.text }}>{p.price != null ? `$${p.price.toFixed(2)}` : '—'}</Text>
                            </View>
                        ))}
                        <View className="flex-row justify-between px-4 py-3">
                            <Text className="font-outfit-bold text-base" style={{ color: OS.muted }}>{t(`${k}.total`)}</Text>
                            <Text className="font-outfit-bold text-xl" style={{ color: OS.blueDark }}>{`$${partsTotal.toFixed(2)}`}</Text>
                        </View>
                    </Card>
                </Body>
                <ActionBar>
                    <PrimaryButton label={t(`${k}.confirm`)} onPress={() => onDone({ partsTotal, parts: chosen, store, stores: [store, ...otherStores] })} />
                </ActionBar>
            </>
        );
    }

    return (
        <>
            <StoresFilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)} value={storesFilter} onApply={(f) => { setStoresFilter(f); setFilterOpen(false); }} />
            {/* roomBelow: the part suggestions drop down under the search field, and must not end up behind the button and the keyboard. */}
            <Body roomBelow={300}>
                <Intro eyebrow={t(`${k}.eyebrow`)} title={t(`${k}.title`)} subtitle={t(`${k}.subtitle`)} />

                {vehicleText ? (
                    // The vehicle in a soft blue card (the blue twin of the green "approved" card), so it reads as the one thing this whole step is about.
                    <View className="mx-4 mt-3.5" style={{ ...cardShadow, borderRadius: 22, borderWidth: 0, backgroundColor: '#F3F7FF' }}>
                    <LinearGradient
                        colors={['#F3F7FF', '#E4EDFF']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={{ borderRadius: 22, borderWidth: 1, borderColor: '#CFDDFB', overflow: 'hidden' }}
                        testID="vehicle-card"
                    >
                        <View className="flex-row items-center px-4 pt-3.5 pb-3" style={{ gap: 10 }}>
                            <View className="flex-1">
                                <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blue }}>{t(`${k}.vehicleEyebrow`)}</Text>
                                <Text className="font-outfit-bold text-xl" style={{ color: OS.blueDark }}>{vehicleDisplayText(vehicle)}</Text>
                            </View>
                        </View>
                        {[...specRows.map((r) => ({ label: t(`${k}.spec.${r.key}`), value: r.value })), ...(vin ? [{ label: 'VIN', value: vin }] : [])].map((row) => (
                            <View key={row.label} className="flex-row justify-between px-4 py-2.5" style={{ gap: 12, borderTopWidth: 1, borderTopColor: '#D3E0FA' }}>
                                <Text className="font-outfit-medium text-[15px]" style={{ color: '#5B6C99' }}>{row.label}</Text>
                                <Text className="font-outfit-semibold text-[15px] flex-1 text-right" style={{ color: OS.text }} selectable>{row.value}</Text>
                            </View>
                        ))}
                    </LinearGradient>
                    </View>
                ) : null}


                <Section title={t(`${k}.listTitle`)} sub={obdFilled ? t(`${k}.matched`) : t(`${k}.searchHint`)} />
                <View className="flex-row mx-4 mt-3.5" style={{ gap: 8 }}>
                    <TextInput
                        value={search}
                        onChangeText={setSearch}
                        onSubmitEditing={addSearched}
                        placeholder={t(`${k}.searchPh`)}
                        placeholderTextColor={OS.mutedLight}
                        returnKeyType="done"
                        className="flex-1 font-outfit-medium text-[15px] px-4"
                        style={{ minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: OS.border, backgroundColor: '#fff', color: OS.text }}
                    />
                    <TouchableOpacity onPress={addSearched} className="justify-center px-5" style={{ minHeight: 52, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2' }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }}>{t(`${k}.add`)}</Text>
                    </TouchableOpacity>
                </View>
                {search.trim() ? (
                    <Card>
                        {suggestions.map((sg) => (
                            <TouchableOpacity key={sg.id} onPress={() => addPart(sg.label)} accessibilityRole="button" className="flex-row items-center px-4 py-3" style={{ gap: 10, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                                <Checkbox checked={false} size={20} />
                                <View className="flex-1">
                                    <View className="self-start px-2.5 py-1 rounded-full" style={{ backgroundColor: OS.blueSoft }}>
                                        <Text className="font-outfit-bold text-[14px]" style={{ color: OS.blueDark }}>{sg.label}</Text>
                                    </View>
                                    {vehicleText ? <Text className="font-outfit-regular text-[13px] mt-1" style={{ color: OS.muted }}>{[vehicleText, specs].filter(Boolean).join(' · ')}</Text> : null}
                                </View>
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity onPress={addSearched} accessibilityRole="button" className="flex-row items-center px-4 py-3" style={{ gap: 10 }}>
                            <Ionicons name="create-outline" size={20} color={OS.muted} />
                            <Text className="flex-1 font-outfit-medium text-[13px]" style={{ color: OS.muted }}>{t(`${k}.addCustom`, { text: search.trim() })}</Text>
                        </TouchableOpacity>
                    </Card>
                ) : null}
                {parts.length > 0 ? (
                <Card>
                {parts.map((p) => (
                    <View key={p.id} style={{ borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                        <View className="px-4 py-3" style={{ gap: 10 }}>
                            <View className="flex-row items-center" style={{ gap: 12 }}>
                                {/* Unticking a part takes it off the list. */}
                                <TouchableOpacity onPress={() => removePart(p.id)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: true }} accessibilityLabel={t(`${k}.removePart`, { part: p.label })} testID={`remove-part-${p.id}`}>
                                    <Checkbox checked size={20} />
                                </TouchableOpacity>
                                <Text className="flex-1 font-outfit-bold text-[15px]" style={{ color: OS.text }}>{p.label}</Text>
                            </View>
                            <PartNumberRow
                                vin={vin}
                                part={p.label}
                                sku={p.sku ?? ''}
                                price={p.price}
                                onSkuChange={(v) => setParts((ps) => ps.map((x) => (x.id === p.id ? { ...x, sku: v } : x)))}
                                onPriceChange={(v) => setPrice(p.id, v)}
                                onUse={(c) => { withdrawIfPending(); setParts((ps) => ps.map((x) => (x.id === p.id ? { ...x, sku: c.partNumber ?? x.sku, price: x.price ?? c.price } : x))); }}
                            />
                        </View>
                    </View>
                ))}
                <View className="flex-row justify-between items-center px-4 py-3.5">
                    <Text className="font-outfit-bold text-base" style={{ color: OS.muted }}>{t(`${k}.total`)}</Text>
                    <Text className="font-outfit-bold text-xl" style={{ color: OS.blueDark }}>${partsTotal.toFixed(2)}</Text>
                </View>
                </Card>
                ) : null}

                <Section title={t(`${k}.nearbyTitle`)} sub={t(`${k}.nearbySub`)} action={chosen && !picking ? { label: t(`${k}.changeStore`), onPress: () => setPicking(true), testID: 'change-store' } : undefined}
                    iconAction={nearby && nearby.length > 0 && !(chosen && !picking) ? { label: t(`${k}.filter.title`), onPress: () => setFilterOpen(true), testID: 'stores-filter', count: storesFilterCount(storesFilter) } : undefined} />
                {/* The list changed (a tire was added) after the stores were searched: the shops shown may not sell it. */}
                {nearby !== null && searchedKey !== null && searchedKey !== kindsKey ? (
                    <View className="flex-row items-center mx-4 mt-3.5" style={{ gap: 10, padding: 12, borderRadius: 14, backgroundColor: OS.blueSoft }} testID="stores-outdated">
                        <Ionicons name="information-circle-outline" size={20} color={OS.blue} />
                        <Text className="flex-1 font-outfit-medium" style={{ ...TYPE.helper, color: OS.blueDark }}>{t(`${k}.listChanged`)}</Text>
                        <TouchableOpacity onPress={() => { setNearby(null); void findStores(); }} accessibilityRole="button" className="items-center justify-center px-4" style={{ minHeight: 40, borderRadius: 12, backgroundColor: '#E6EAF2' }} testID="stores-search-again">
                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#4A5470' }}>{t(`${k}.searchAgain`)}</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
                {nearby && nearby.length > 0 && !(chosen && !picking) ? (
                    <View className="mx-4 mt-3.5 flex-row items-center" style={{ minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: OS.border, backgroundColor: '#fff', paddingHorizontal: 14, gap: 8 }}>
                        <Ionicons name="search" size={18} color={OS.mutedLight} />
                        <TextInput
                            value={storeQuery}
                            onChangeText={setStoreQuery}
                            placeholder={t(`${k}.storeSearchPh`)}
                            placeholderTextColor={OS.mutedLight}
                            returnKeyType="search"
                            autoCorrect={false}
                            className="flex-1 font-outfit-medium text-[15px]"
                            style={{ color: OS.text }}
                            testID="store-search"
                        />
                        {storeQuery ? (
                            <TouchableOpacity onPress={() => setStoreQuery('')} accessibilityRole="button" accessibilityLabel={t(`${k}.storeSearchClear`)} hitSlop={8}>
                                <Ionicons name="close-circle" size={18} color={OS.mutedLight} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}
                {nearby === null ? (
                    <View className="mx-4 mt-3.5">
                        <StackedBarContext.Provider value>
                            <PrimaryButton label={searching ? t(`${k}.nearbyLoading`) : t(`${k}.findStores`)} onPress={() => void findStores()} disabled={searching} testID="find-stores" />
                        </StackedBarContext.Provider>
                    </View>
                ) : nearby.length === 0 ? (
                    <View className="mx-4 mt-3.5">
                        <Text className="font-outfit-regular text-[13px] mb-3" style={{ color: OS.muted }}>{t(`${k}.nearbyEmpty`)}</Text>
                        <GhostButton label={t(`${k}.findStores`)} onPress={() => { setNearby(null); void findStores(); }} />
                    </View>
                ) : picking && viewMode === 'list' && pickedKinds.size > 0 && shown.length > 0 ? (
                    <>
                        {/* What was chosen sits in its own card, apart from the stores still to pick from. */}
                        <Card>{chosenAll.map((c, i, list) => renderStore(c, i, list))}</Card>
                        {neededKinds.some((kd) => !pickedKinds.has(kd)) ? (
                            <View className="flex-row items-center mx-4 mt-3.5" style={{ gap: 10, padding: 12, borderRadius: 14, backgroundColor: OS.blueSoft }} testID="stores-next-kind">
                                <Ionicons name="checkmark-circle" size={20} color={OS.blue} />
                                <Text className="flex-1 font-outfit-medium" style={{ ...TYPE.helper, color: OS.blueDark }}>
                                    {t(`${k}.pickNext`, { done: t(`${k}.kind_${[...pickedKinds][0]}`), next: t(`${k}.kind_${neededKinds.find((kd) => !pickedKinds.has(kd))}`) })}
                                </Text>
                            </View>
                        ) : null}
                        {listShown.some((n) => !storeIds.includes(n.id)) ? <Card>{listShown.filter((n) => !storeIds.includes(n.id)).map((n, i, list) => renderStore(n, i, list))}</Card> : null}
                    </>
                ) : (
                    <Card>
                        {chosen && !picking ? (
                            chosenAll.map((c, i, list) => renderStore(c, i, list))
                        ) : (
                        <>
                            {shown.length === 0 ? (
                                storeQuery.trim() ? (
                                    <View className="px-4 py-3" style={{ gap: 10 }} testID="stores-none">
                                        <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{t(`${k}.storeSearchNone`, { q: storeQuery.trim() })}</Text>
                                        <GhostButton label={lookingUp ? t(`${k}.nearbyLoading`) : t(`${k}.storeSearchGoogle`)} onPress={() => { if (!lookingUp) void lookUpStore(); }} />
                                    </View>
                                ) : (
                                    <Text className="font-outfit-regular text-[13px] px-4 py-3" style={{ color: OS.muted }} testID="stores-none">{t(`${k}.filter.noneOpen`)}</Text>
                                )
                            ) : viewMode === 'list' ? (
                                <>
                                    {listShown.map((n, i, list) => renderStore(n, i, list))}
                                </>
                            ) : (
                                <>
                                    <View className="overflow-hidden mx-4 mt-3" style={{ height: 200, borderRadius: 14 }}>
                                        <MapView
                                            provider={MAP_PROVIDER}
                                            style={{ width: '100%', height: '100%' }}
                                            initialRegion={{
                                                latitude: jobLocation?.lat ?? shown[0].latitude,
                                                longitude: jobLocation?.lng ?? shown[0].longitude,
                                                latitudeDelta: Math.max(0.04, ...shown.map((n) => Math.abs(n.latitude - (jobLocation?.lat ?? shown[0].latitude)) * 2.4)),
                                                longitudeDelta: Math.max(0.04, ...shown.map((n) => Math.abs(n.longitude - (jobLocation?.lng ?? shown[0].longitude)) * 2.4)),
                                            }}
                                        >
                                            {jobLocation ? <Marker coordinate={{ latitude: jobLocation.lat, longitude: jobLocation.lng }} title={t(`${k}.jobHere`)} pinColor="#2B66F8" /> : null}
                                            {shown.map((n) => (
                                                <Marker key={n.id} coordinate={{ latitude: n.latitude, longitude: n.longitude }} title={n.name} pinColor={storeIds.includes(n.id) ? '#1FA971' : '#CF6B6B'} onPress={() => pickStore(n.id)} />
                                            ))}
                                        </MapView>
                                    </View>
                                    {chosenAll.length > 0 ? chosenAll.map((c, i, list) => renderStore(c, i, list)) : <Text className="font-outfit-regular text-[13px] px-4 py-3" style={{ color: OS.muted }}>{t(`${k}.pickOnMap`)}</Text>}
                                </>
                            )}
                        </>
                        )}
                    </Card>
                )}

                {approval !== 'idle' ? <Section title={t(`${k}.approvalTitle`)} /> : null}
                {request?.status === 'rejected' || request?.status === 'expired' ? (
                    <Card>
                        <View className="flex-row items-center gap-2.5 px-4 py-3.5">
                            <Ionicons name="close-circle" size={22} color={OS.red} />
                            <View className="flex-1">
                                <Text className="font-outfit-bold text-[14px]" style={{ color: OS.text }}>{t(`${k}.${request.status === 'rejected' ? 'rejected' : 'expired'}`)}</Text>
                                {request.status === 'rejected' && request.reason ? <Text className="font-outfit-medium text-[13px] mt-0.5" style={{ color: OS.muted }}>{request.reason}</Text> : null}
                                <Text className="font-outfit-regular text-[13px] mt-0.5" style={{ color: OS.muted }}>{t(`${k}.editAndResend`)}</Text>
                            </View>
                        </View>
                    </Card>
                ) : null}
                {missingPrice && parts.some((p) => p.checked) ? <Text className="font-outfit-medium mx-5 mt-3" style={{ ...TYPE.helper, color: OS.red }} testID="price-required">{t(`${k}.priceRequired`)}</Text> : null}
                {sendError ? <Text className="font-outfit-medium text-[13px] mx-5 mt-3" style={{ color: OS.red }}>{t(`${k}.sendFailed`)}</Text> : null}
            </Body>
            {keyboardOpen ? null : (
                <ActionBar stacked>
                    {/* A disabled button says nothing: tell the technician the one thing still missing, and what it unlocks. */}
                    {sendBlocker ? (
                        <View testID="send-blocker" className="flex-row items-center justify-center" style={{ gap: 6 }}>
                            <Ionicons name="information-circle" size={18} color={OS.blueDark} />
                            <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: OS.blueDark, flexShrink: 1 }}>{t(`${k}.${sendBlocker}`)}</Text>
                        </View>
                    ) : null}
                    <PrimaryButton
                        label={t(`${k}.${request?.status === 'rejected' || request?.status === 'expired' ? 'sendAgain' : 'sendApproval'}`)}
                        onPress={() => void sendApproval()}
                        disabled={!parts.some((p) => p.checked) || !chosen || missingPrice}
                    />
                </ActionBar>
            )}
        </>
    );
}

// ─────────── Evaluate options (can't resolve) ───────────
const REASONS = ['notReported', 'obdFlag', 'noParts', 'needsShop', 'other'];

export function ScreenEvaluateOptions({ context, onSelect, checklist: initialChecklist, onChecklistChange, step: controlledStep, onStepChange }: {
    context: 'checkin' | 'execution';
    onSelect: (r: RedirectReason) => void;
    checklist?: Record<string, boolean>;
    onChecklistChange?: (c: Record<string, boolean>) => void;
    /** Which of the two steps is open (why it can't be done, then the maintenance check). Held by the screen when its back arrow has to step back. */
    step?: 'why' | 'checklist';
    onStepChange?: (step: 'why' | 'checklist') => void;
}) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.options';
    const [reason, setReason] = React.useState<string | null>(null);
    const [note, setNote] = React.useState('');
    const [ownStep, setOwnStep] = React.useState<'why' | 'checklist'>('why');
    const step = controlledStep ?? ownStep;
    const setStep = onStepChange ?? setOwnStep;
    const checklist = useMaintenanceItems(initialChecklist, onChecklistChange);
    const label = (id: string) => t(`${k}.reasons.${id}`);
    const eyebrow = context === 'checkin' ? t(`${k}.eyebrowCheckin`) : t(`${k}.eyebrowExecution`);

    // Two short screens instead of one long one: why it can't be done here, then the maintenance check before closing.
    if (step === 'checklist') {
        return (
            <>
                <Body>
                    <Intro eyebrow={eyebrow} tone="red" title={t(`${k}.checklistTitle`)} subtitle={t(`${k}.checklistIntro`)} />
                    <MaintenanceChecklist state={checklist} />
                    <Tip>{t(`${k}.tip`)}</Tip>
                </Body>
                <ActionBar>
                    <PrimaryButton
                        label={t(`${k}.confirm`)}
                        onPress={() => reason && onSelect({ id: reason, label: label(reason), note })}
                        disabled={!reason}
                        // It closes the visit, like the other "finish" buttons of the technician: green marks the action that ends the job, not a good outcome.
                        tone="green"
                    />
                </ActionBar>
            </>
        );
    }

    return (
        <>
            <Body>
                <Intro eyebrow={eyebrow} tone="red" title={t(`${k}.title`)} subtitle={t(`${k}.subtitle`)} />

                <Card>
                    <View className="px-4 pt-4 pb-1">
                        <Text className="font-outfit-bold" style={{ ...TYPE.question, color: OS.text }}>{t(`${k}.whyTitle`)}</Text>
                    </View>
                    {REASONS.map((id) => {
                        const selected = reason === id;
                        return (
                            <TouchableOpacity
                                key={id}
                                onPress={() => setReason(id)}
                                activeOpacity={0.7}
                                accessibilityRole="radio"
                                accessibilityState={{ selected }}
                                className="flex-row items-center px-4 py-3.5"
                                style={{ gap: 12, backgroundColor: selected ? OS.blueSofter : 'transparent', borderTopWidth: 1, borderTopColor: OS.borderSoft }}
                            >
                                <View className="items-center justify-center" style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? OS.blue : OS.border, backgroundColor: selected ? OS.blue : '#FFFFFF' }}>
                                    {selected ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
                                </View>
                                <Text className={`flex-1 ${selected ? 'font-outfit-bold' : 'font-outfit-medium'}`} style={{ ...TYPE.body, color: selected ? OS.blueDark : OS.text }}>{label(id)}</Text>
                            </TouchableOpacity>
                        );
                    })}

                    {reason ? (
                        <View className="px-4 pt-1 pb-4" style={{ borderTopWidth: 1, borderTopColor: OS.borderSoft }}>
                            <NoteInput value={note} onChangeText={setNote} white rows={3} placeholder={reason === 'other' ? t(`${k}.otherPh`) : t(`${k}.notePh`)} />
                        </View>
                    ) : null}
                </Card>
            </Body>
            <ActionBar>
                <PrimaryButton label={t('appointments.onSite.common.continue')} onPress={() => setStep('checklist')} disabled={!reason} testID="options-continue" />
            </ActionBar>
        </>
    );
}

/**
 * The work notes: what the technician did, each thing with a title and its explanation ("Brakes" / "Replaced the front pads…"). It is the
 * written record of the work (the owner's protection and the technician's), so the explanation has room: an open box, not a line. Added one
 * by one whenever the technician remembers them; tapping an entry takes it back to the form to correct it. The keyboard's own microphone
 * dictates into either field. Stored in the visit's single `workNotes` text (see lib/onsite/workNotes.ts).
 */
/** The titles that fit the job the technician went to do: the parts bought and the kind of work the reported issue names. */
export function workNoteSuggestions(issue: string, partLabels: string[]): { key: string; kind: 'chip' | 'part' }[] {
    const text = `${issue} ${partLabels.join(' ')}`.toLowerCase();
    const rules: [string, RegExp][] = [
        ['chipBrakes', /brake|freno|pad|pastilla|rotor|disc/],
        ['chipOil', /\boil\b|aceite/],
        ['chipBattery', /batter|bater/],
        ['chipAC', /a\/c|\bac\b|air.?cond|aire|cooler|refriger|compressor|compresor/],
        ['chipTires', /tire|tyre|llanta|neum|gomas?\b|wheel|rueda/],
    ];
    const kinds = rules.filter(([, re]) => re.test(text)).map(([key]) => ({ key, kind: 'chip' as const }));
    // Nothing recognisable in the job: the one that always fits.
    return [...(kinds.length ? kinds : [{ key: 'chipDiagnosis', kind: 'chip' as const }]), ...partLabels.slice(0, 2).map((p) => ({ key: p, kind: 'part' as const }))];
}

/** The titles that fit a tow's written record: the vehicle's state, the hook-up, any damage, what was inside and the hand-over. */
export const TOW_NOTE_SUGGESTIONS: { key: string; kind: 'chip' | 'part' }[] = ['chipCondition', 'chipHookup', 'chipDamage', 'chipBelongings', 'chipDelivery'].map((key) => ({ key, kind: 'chip' as const }));

/** The titles that fit a locksmith's written record: what was found, how it was opened, any damage, the keys and locks, and the hand-over. */
export const LOCKSMITH_NOTE_SUGGESTIONS: { key: string; kind: 'chip' | 'part' }[] = ['chipSituation', 'chipMethod', 'chipDamage', 'chipKeys', 'chipHandover'].map((key) => ({ key, kind: 'chip' as const }));

function WorkNotesList({ value, onChange, suggestions, tow = false, locksmith = false }: { value: string; onChange: (next: string) => void; /** A tow's record has its own examples, hint and placeholders. */ tow?: boolean; /** So does a locksmith's: no brakes or oil changes. */ locksmith?: boolean; /** Titles related to the job (see workNoteSuggestions). */ suggestions: { key: string; kind: 'chip' | 'part' }[] }) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.resolve';
    // The texts a tow words differently: the hint and the placeholders of the two fields, and the titles it suggests.
    const nk = (key: string) => (tow ? `appointments.onSite.tow.resolve.${key}` : locksmith ? `appointments.onSite.locksmith.resolve.${key}` : `${k}.${key}`);
    const entries = parseWorkNotes(value);
    const [title, setTitle] = React.useState('');
    const [body, setBody] = React.useState('');
    const bodyRef = React.useRef<TextInput>(null);
    const canAdd = title.trim().length > 0;
    const add = () => {
        if (!canAdd) return;
        onChange(serializeWorkNotes([...entries, { title, body }]));
        setTitle('');
        setBody('');
    };
    const remove = (i: number) => onChange(serializeWorkNotes(entries.filter((_, j) => j !== i)));
    const edit = (i: number) => {
        // What was being typed is kept: it goes back to the list before the entry takes its place in the form.
        const rest = entries.filter((_, j) => j !== i);
        onChange(serializeWorkNotes(canAdd ? [...rest, { title, body }] : rest));
        setTitle(entries[i].title);
        setBody(entries[i].body);
    };
    // The suggestions not already used as the title of an entry.
    const visibleSuggestions = suggestions.map((sg) => ({ sg, label: sg.kind === 'chip' ? t(nk(sg.key)) : sg.key })).filter(({ label }) => !entries.some((e) => e.title.trim().toLowerCase() === label.toLowerCase()));
    const field = { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: OS.border, fontSize: 16, color: OS.text } as const;
    return (
        <View testID="work-notes">
            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: OS.muted, marginTop: 2 }}>{t(nk('notesHint'))}</Text>
            {entries.length > 0 ? (
                <View style={{ marginTop: 10, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: OS.borderSoft, overflow: 'hidden' }}>
                    {entries.map((e, i) => (
                        <View key={`${i}-${e.title}`} className="flex-row items-start" style={{ gap: 10, paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: i < entries.length - 1 ? 1 : 0, borderBottomColor: OS.borderSoft }} testID={`work-note-${i}`}>
                            <View className="items-center justify-center" style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: OS.greenSoft, marginTop: 1 }}>
                                <Ionicons name="checkmark" size={16} color={OS.greenDark} />
                            </View>
                            <TouchableOpacity className="flex-1" onPress={() => edit(i)} activeOpacity={0.7} accessibilityRole="button" accessibilityHint={t(`${k}.notesEditHint`)}>
                                <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: OS.text }}>{e.title}</Text>
                                {e.body ? <Text className="font-outfit-regular" style={{ fontSize: 15, lineHeight: 21, color: OS.muted, marginTop: 2 }}>{e.body}</Text> : null}
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => remove(i)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('appointments.onSite.common.remove')} className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#EEF1F6' }}>
                                <Ionicons name="close" size={16} color="#4B5563" />
                            </TouchableOpacity>
                        </View>
                    ))}
                </View>
            ) : null}

            {/* Titles related to the job, on one line (it scrolls sideways): "Suggested", so they read as references, not as something to fill in. */}
            {visibleSuggestions.length > 0 ? (
            <View className="flex-row items-center" style={{ marginTop: 14, gap: 8 }} testID="work-note-suggestions">
                <Text className="font-outfit-semibold" style={{ fontSize: 13, color: OS.mutedLight }}>{t(`${k}.notesSuggested`)}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }} keyboardShouldPersistTaps="handled">
                    {visibleSuggestions.map(({ sg, label }) => {
                        const on = title === label;
                        return (
                            <TouchableOpacity key={sg.key} onPress={() => { setTitle(label); bodyRef.current?.focus(); }} activeOpacity={0.8} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? OS.blue : '#F1F4FA', borderWidth: 1, borderColor: on ? OS.blue : '#DCE4F5' }}>
                                <Text className="font-outfit-medium" style={{ fontSize: 14, color: on ? '#FFFFFF' : '#4A5470' }} numberOfLines={1}>{label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>
            ) : null}

            {/* One card: the title on top, the story under it, the way to dictate at the bottom. */}
            <View style={{ marginTop: 12, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: OS.border, overflow: 'hidden' }}>
                <TextInput
                    value={title}
                    onChangeText={setTitle}
                    onSubmitEditing={() => bodyRef.current?.focus()}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    autoCapitalize="sentences"
                    placeholder={t(nk('notesTitlePh'))}
                    placeholderTextColor={OS.mutedLight}
                    className="font-outfit-bold"
                    style={{ height: 54, paddingHorizontal: 16, fontSize: 18, color: OS.text, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}
                    testID="work-note-title"
                />
                <TextInput
                    ref={bodyRef}
                    value={body}
                    onChangeText={setBody}
                    multiline
                    scrollEnabled={false}
                    textAlignVertical="top"
                    autoCapitalize="sentences"
                    placeholder={t(nk('notesBodyPh'))}
                    placeholderTextColor={OS.mutedLight}
                    className="font-outfit-regular"
                    style={{ minHeight: 110, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 8, fontSize: 16, lineHeight: 23, color: OS.text }}
                    testID="work-note-input"
                />
                <View className="flex-row items-center" style={{ gap: 6, paddingHorizontal: 16, paddingBottom: 12 }}>
                    <Ionicons name="mic-outline" size={16} color={OS.mutedLight} />
                    <Text className="flex-1 font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: OS.mutedLight }}>{t(`${k}.notesDictate`)}</Text>
                </View>
            </View>
            <TouchableOpacity
                onPress={add}
                disabled={!canAdd}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="flex-row items-center justify-center"
                style={{ minHeight: 52, borderRadius: 14, gap: 6, marginTop: 10, backgroundColor: OS.blueSoft, opacity: canAdd ? 1 : 0.6 }}
                testID="work-note-add"
            >
                <Ionicons name="add" size={20} color={OS.blue} />
                <Text className="font-outfit-bold" style={{ fontSize: 16, color: OS.blue }}>{t(`${k}.notesAdd`)}</Text>
            </TouchableOpacity>
        </View>
    );
}

// ─────────── Resolve the issue ───────────
export function ScreenResolveIncident({
    issue, bought, workStartedAt, workNotes, onWorkNotesChange,
    onResolved, onNotResolved, part, onWorkDone, onProofDone, tow = false, locksmith = false,
}: {
    /** A tow reads as hooking up and delivering, not as a repair. */
    tow?: boolean;
    /** What the owner approved on top (new keys, extras) reads as extras, not as parts bought. */
    locksmith?: boolean;
    issue: string;
    /** The parts the technician bought for this job, shown under the reported issue. */
    bought?: PartsOrder | null;
    /** When the repair started, per the server (ISO); the timer counts from it. */
    workStartedAt: string | null;
    workNotes: string;
    onWorkNotesChange: (notes: string) => void;
    onResolved: () => void;
    onNotResolved: () => void;
    /**
     * Which of the three screens this is. They are separate stops of the visit: the work (assistance), how it went (assistance, after the
     * maintenance check) and the photos of the result (check-out).
     */
    part: 'work' | 'proof' | 'outcome';
    onWorkDone: () => void;
    onProofDone: () => void;
}) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.resolve';
    // The wording a tow changes; everything else keeps the repair texts.
    const TOW_KEYS = ['eyebrow', 'stepWorkTitle', 'stepWorkSub', 'issueLabel', 'working', 'timerLabel', 'done', 'doneNext', 'stepProofTitle', 'stepProofSub', 'workTitle', 'outcomeEyebrow', 'outcomeTitle', 'resolvedTitle', 'resolvedSub', 'notResolvedTitle', 'notResolvedSub'];
    // A locksmith job reads as opening or changing the lock, not as a repair: its own set, over the same keys a tow changes.
    const tk = (key: string) => t(tow && TOW_KEYS.includes(key) ? `appointments.onSite.tow.resolve.${key}` : locksmith && TOW_KEYS.includes(key) ? `appointments.onSite.locksmith.resolve.${key}` : `${k}.${key}`);
    const [outcome, setOutcome] = React.useState<'resolved' | 'not' | null>(null);
    // When the screen opens with no start time yet, the repair starts now on this phone. The server stamps its own clock a moment later: it
    // is not used for the running timer, or the count would jump by however much the two clocks differ. A screen reopened on a repair that
    // is already running (the app was closed) counts from the server's time.
    const openedFresh = React.useRef(workStartedAt ? null : Date.now());
    const startedAt = React.useMemo(() => openedFresh.current ?? (workStartedAt ? new Date(workStartedAt).getTime() : Date.now()), [workStartedAt]);
    const [seconds, setSeconds] = React.useState(() => Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    const [notes, setNotes] = React.useState(workNotes);
    React.useEffect(() => {
        const id = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000))), 1000);
        return () => clearInterval(id);
    }, [startedAt]);

    // Save the notes once the mechanic stops typing.
    const saveNotes = React.useRef(onWorkNotesChange);
    saveNotes.current = onWorkNotesChange;
    React.useEffect(() => {
        if (notes === workNotes) return;
        const id = setTimeout(() => saveNotes.current(notes), 800);
        return () => clearTimeout(id);
    }, [notes, workNotes]);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');

    return (
        <>
            <Body>
                {part === 'work' ? (
                    <>
                        <Intro eyebrow={tk('eyebrow')} title={tk('stepWorkTitle')} subtitle={tk('stepWorkSub')} />
                        {/* What the customer reported, as a row of its own instead of a loose line under the title. */}
                        <Card>
                            <InfoRow icon="construct-outline" label={tk('issueLabel')} value={issue} last={!bought} />
                            {bought ? (
                                <InfoRow icon={locksmith ? 'pricetag-outline' : 'cart-outline'} label={t(locksmith ? 'appointments.onSite.locksmith.extrasLabel' : `${k}.boughtLabel`)} value={`${bought.parts.map((p) => p.label).join(', ')} · $${bought.partsTotal.toFixed(2)}`} last />
                            ) : null}
                        </Card>
                        <LinearGradient
                            colors={['#2F6BFF', '#1E56E3', '#0B2A8E']}
                            locations={[0, 0.5, 1]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 0.9, y: 1 }}
                            style={{ marginHorizontal: 16, marginTop: 14, borderRadius: 20, padding: 16 }}
                            testID="job-in-progress"
                        >
                            {/* What is going on, as a badge on top and under it the timer, with the animation beside them: the card stays low. */}
                            <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                                <View style={{ gap: 10, flexShrink: 1 }}>
                                    <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                                        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' }} />
                                        <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#FFFFFF' }}>{tk('working')}</Text>
                                    </View>
                                    <View>
                                        <Text className="font-outfit-bold" style={{ fontSize: 48, lineHeight: 54, letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{mm}:{ss}</Text>
                                        <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{tk('timerLabel')}</Text>
                                    </View>
                                </View>
                                <WorkingAnimation label={tk('working')} size={112} />
                            </View>
                        </LinearGradient>

                        {/* A tip under the card: one at a time, a new one every few seconds. */}
                        <View style={{ marginHorizontal: 16, marginTop: 14 }}>
                            <TipCard kind={tow ? 'tow' : locksmith ? 'locksmith' : 'repair'} />
                        </View>


                    </>
                ) : null}

                {part === 'proof' ? (
                    <>
                        <Intro eyebrow={t(`${k}.proofEyebrow`)} title={tk('stepProofTitle')} subtitle={tk('stepProofSub')} />
                        <View style={{ marginTop: 18 }}>
                            <ProofCapture photoKind="proof" videoKind="walkaround_out" />
                        </View>
                        <View className="mx-4" style={{ marginTop: 26 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 17, lineHeight: 23, color: OS.text }}>
                                {tk('workTitle')}
                                <Text className="font-outfit-medium" style={{ fontSize: 13, color: OS.mutedLight }}>  {t('appointments.onSite.common.optional')}</Text>
                            </Text>
                            <WorkNotesList value={notes} onChange={setNotes} tow={tow} locksmith={locksmith} suggestions={tow ? TOW_NOTE_SUGGESTIONS : locksmith ? LOCKSMITH_NOTE_SUGGESTIONS : workNoteSuggestions(issue, (bought?.parts ?? []).map((p) => p.label))} />
                        </View>
                    </>
                ) : null}

                {part === 'outcome' ? (
                    <>
                        <Intro eyebrow={tk('outcomeEyebrow')} title={tk('outcomeTitle')} />
                        <View className="mx-4 mt-3" style={{ gap: 10 }}>
                            {([
                                { id: 'resolved' as const, icon: 'checkmark-circle-outline' as const, title: tk('resolvedTitle'), sub: tk('resolvedSub'), ink: OS.greenDark, soft: OS.greenSoft },
                                { id: 'not' as const, icon: 'close-circle-outline' as const, title: tk('notResolvedTitle'), sub: tk('notResolvedSub'), ink: OS.red, soft: OS.redSoft },
                            ]).map((o) => {
                                const on = outcome === o.id;
                                return (
                                    <TouchableOpacity
                                        key={o.id}
                                        onPress={() => setOutcome(o.id)}
                                        activeOpacity={0.8}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: on }}
                                        className="flex-row items-center"
                                        style={{ gap: 12, padding: 14, borderRadius: 18, backgroundColor: on ? o.soft : '#FFFFFF', borderWidth: 1.5, borderColor: on ? o.ink : OS.border }}
                                        testID={`resolve-${o.id}`}
                                    >
                                        <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: on ? '#FFFFFF' : o.soft }}>
                                            <Ionicons name={o.icon} size={24} color={o.ink} />
                                        </View>
                                        <View className="flex-1">
                                            <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: OS.text }}>{o.title}</Text>
                                            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: OS.muted, marginTop: 1 }}>{o.sub}</Text>
                                        </View>
                                        <View className="items-center justify-center" style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? o.ink : OS.border, backgroundColor: on ? o.ink : '#FFFFFF' }}>
                                            {on ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </>
                ) : null}
            </Body>
            <ActionBar stacked>
                {part === 'work' ? (
                    <>
                        {/* What finishing leads to: the maintenance checklist, which has to be filled in before the job can close. */}
                        <View className="flex-row items-center justify-center" style={{ gap: 6 }} testID="resolve-work-next">
                            <Ionicons name="arrow-forward-circle-outline" size={18} color={OS.muted} />
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: OS.muted }}>{tk('doneNext')}</Text>
                        </View>
                        <PrimaryButton label={tk('done')} onPress={onWorkDone} testID="resolve-work-done" />
                    </>
                ) : part === 'proof' ? (
                    <>
                        <PrimaryButton label={t('appointments.onSite.common.continue')} onPress={onProofDone} testID="resolve-proof-next" />
                    </>
                ) : (
                    <>
                        <PrimaryButton
                            label={t('appointments.onSite.common.continue')}
                            onPress={() => (outcome === 'resolved' ? onResolved() : outcome === 'not' ? onNotResolved() : undefined)}
                            disabled={!outcome}
                            testID="resolve-continue"
                        />
                    </>
                )}
            </ActionBar>
        </>
    );
}

// ─────────── Final check (after the repair is resolved) ───────────
export function ScreenFinalCheck({ checklist: initialChecklist, onChecklistChange, onDone }: {
    checklist?: Record<string, boolean>;
    onChecklistChange?: (c: Record<string, boolean>) => void;
    onDone: () => void;
}) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.finalCheck';
    const w = 'appointments.onSite.resolve';
    const checklist = useMaintenanceItems(initialChecklist, onChecklistChange);
    // Set once the mechanic tries to finish with the checklist unfinished: the checklist then stays flagged.
    const [warned, setWarned] = React.useState(false);
    const [warnOpen, setWarnOpen] = React.useState(false);

    /** Finishing without the checklist hurts the rating and the assistance's compliance: say so first. */
    const finish = () => {
        if (checklist.allChecked) {
            onDone();
            return;
        }
        setWarned(true);
        setWarnOpen(true);
    };

    return (
        <>
            <Body>
                <Intro eyebrow={t(`${k}.eyebrow`)} title={t(`${k}.title`)} subtitle={t(`${k}.subtitle`)} />
                <MaintenanceChecklist state={checklist} highlight={warned && !checklist.allChecked} />
            </Body>
            <ActionBar>
                <PrimaryButton label={t(`${k}.finish`)} onPress={finish} testID="final-check-finish" />
            </ActionBar>
            <OnSiteDialog
                visible={warnOpen}
                tone="orange"
                icon="clipboard-outline"
                title={t(`${w}.checklistWarnTitle`)}
                body={t(`${w}.checklistWarnBody`)}
                primaryLabel={t(`${w}.checklistWarnFix`)}
                onPrimary={() => setWarnOpen(false)}
                secondaryLabel={t(`${w}.checklistWarnSkip`)}
                onSecondary={() => {
                    setWarnOpen(false);
                    onDone();
                }}
                testID="checklist-warning"
            />
        </>
    );
}

// ─────────── Maintenance (standalone; not linked in the flow, as in the design) ───────────
export function ScreenMaintenance({ onNext }: { onNext: () => void }) {
    const { t } = useServiceTranslation();
    const k = 'appointments.onSite.maintenance';
    const checklist = useMaintenanceItems();
    return (
        <>
            <Body>
                <Intro eyebrow={t(`${k}.eyebrow`)} tone="green" title={t(`${k}.title`)} subtitle={t(`${k}.intro`)} />
                <MaintenanceChecklist state={checklist} withHeader={false} compact={false} />
            </Body>
            <ActionBar>
                <PrimaryButton label={t(`${k}.finish`)} onPress={onNext} disabled={!checklist.allChecked} tone="green" />
            </ActionBar>
        </>
    );
}
