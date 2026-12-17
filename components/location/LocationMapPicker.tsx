import * as Location from 'expo-location';
import { Briefcase, ChevronDown, Home, MapPin, Navigation } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, Platform, Text, TouchableOpacity, View } from 'react-native';

import { OwnerSheet, SheetOption } from '@/components/dashboard/OwnerHomeBlocks';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import MapView, { Marker, type Region } from '@/components/ui/Map';
import { addressDisplayName } from '@/lib/address';
import type { Address } from '@/lib/dao/interfaces';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import type { ParsedAddress } from '@/lib/places';
import { appAlert } from '@/lib/ui/appAlert';

const FALLBACK_REGION: Region = { latitude: 39.8, longitude: -98.6, latitudeDelta: 30, longitudeDelta: 30 };
const GEOCODE_TIMEOUT_MS = 5000;
const CLOSE_UP = { latitudeDelta: 0.005, longitudeDelta: 0.005 };

/** The place the picker reports: what is shown on the card and the coordinates behind it. */
export interface PickedPlace {
    line: string;
    lat: number;
    lng: number;
    zip: string;
    city: string;
    state: string;
    source: 'saved' | 'current' | 'search';
}

type Coords = { latitude: number; longitude: number };

/**
 * The location picker of the immediate request (screen "Indicate your location"), as a component: a search box, a map with a pin
 * that follows a tap or a pan, and the "Selected Location" card whose "Change" opens the saved addresses. It starts on where the
 * phone is, as that screen does, and reports every change through `onChange`.
 */
export function LocationMapPicker({
    value,
    onChange,
    addresses,
    onSearchFocus,
}: {
    /** The place already chosen (a restored draft): the map opens there instead of on the phone's position. */
    value: PickedPlace | null;
    onChange: (place: PickedPlace) => void;
    addresses: Address[];
    /** The search box was focused: the screen can bring it into view. */
    onSearchFocus?: (field: View | null) => void;
}) {
    const { t } = useTranslation();
    const [region, setRegion] = useState<Region | null>(value ? { latitude: value.lat, longitude: value.lng, ...CLOSE_UP } : null);
    const [marker, setMarker] = useState<Coords | null>(value ? { latitude: value.lat, longitude: value.lng } : null);
    const [label, setLabel] = useState(value?.line ?? t('requestAssistance.locationMap.myCurrentLocation'));
    const [loading, setLoading] = useState(!value);
    // The map is for the phone's own position (and for fine-tuning the pin): a typed or saved address closes it, so the next field is in reach; "My current
    // location" opens it again. A restored place that came from a search or a saved address starts closed.
    const [mapOpen, setMapOpen] = useState(!value || value.source === 'current');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickedId, setPickedId] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const searchField = useRef<View>(null);
    // Until the owner moves the map (or a fix / search / saved address sets a place), the map's own first "region changed" event must not
    // count as a choice: with no GPS fix the map opens over the whole country and its centre is not where the vehicle is.
    const placed = useRef(!!value);
    // The pan handler must not overwrite the label right after the pin was moved on purpose (a search, a saved address, a drag).
    const suppress = useRef(false);
    const suppressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const latest = useRef(onChange);
    useEffect(() => {
        latest.current = onChange;
    });

    const suppressSync = (ms = 600) => {
        suppress.current = true;
        if (suppressTimer.current) clearTimeout(suppressTimer.current);
        suppressTimer.current = setTimeout(() => {
            suppress.current = false;
        }, ms);
    };

    const toLine = (a: Location.LocationGeocodedAddress) =>
        `${a.streetNumber || ''} ${a.street || ''}, ${a.city || ''}, ${a.region || ''}`.trim().replace(/^, |, $/g, '').replace(/, ,/g, ',');

    /** Reverse-geocodes the coordinates (best effort, bounded) and reports the place. */
    const report = async (coords: Coords, source: PickedPlace['source'], fallbackLabel: string) => {
        let line = fallbackLabel;
        let zip = '';
        let city = '';
        let state = '';
        try {
            const found = await Promise.race([
                Location.reverseGeocodeAsync(coords),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), GEOCODE_TIMEOUT_MS)),
            ]);
            const a = found?.[0];
            if (a) {
                line = toLine(a) || fallbackLabel;
                zip = a.postalCode || '';
                city = a.city || '';
                state = a.region || '';
            }
        } catch (e) {
            console.log('Reverse geocode failed', e);
        }
        setLabel(line);
        latest.current({ line, lat: coords.latitude, lng: coords.longitude, zip, city, state, source });
    };

    // Opens on where the phone is (unless a place was already chosen), like the immediate request does.
    useEffect(() => {
        if (value) {
            // A restored place: the map's first region event must not geocode it again.
            suppressSync(1000);
            return;
        }
        let alive = true;
        (async () => {
            try {
                if (Platform.OS !== 'web') {
                    const { status } = await Location.requestForegroundPermissionsAsync();
                    if (status !== 'granted') {
                        appAlert(t('requestAssistance.locationMap.permissionDenied'));
                        if (alive) setRegion(FALLBACK_REGION);
                        return;
                    }
                }
                const fix = await getCurrentPositionOrNull();
                if (!fix) {
                    appAlert(t('requestAssistance.locationMap.unavailable'));
                    if (alive) setRegion(FALLBACK_REGION);
                    return;
                }
                if (!alive) return;
                placed.current = true;
                suppressSync();
                setRegion({ latitude: fix.coords.latitude, longitude: fix.coords.longitude, ...CLOSE_UP });
                setMarker(fix.coords);
                setLoading(false);
                await report(fix.coords, 'current', t('requestAssistance.locationMap.myCurrentLocation'));
            } catch (e) {
                console.log('Location setup failed', e);
                if (alive) setRegion((r) => r ?? FALLBACK_REGION);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const moveTo = (coords: Coords, source: PickedPlace['source'], fallbackLabel: string, parsed?: Partial<PickedPlace>) => {
        placed.current = true;
        suppressSync();
        setRegion({ ...coords, ...CLOSE_UP });
        setMarker(coords);
        setLabel(fallbackLabel);
        if (parsed) {
            latest.current({ line: fallbackLabel, lat: coords.latitude, lng: coords.longitude, zip: parsed.zip ?? '', city: parsed.city ?? '', state: parsed.state ?? '', source });
        } else {
            void report(coords, source, fallbackLabel);
        }
    };

    const handleSelectSearch = (address: ParsedAddress) => {
        const line = address.formatted || `${address.street}, ${address.city} ${address.zip}`.trim();
        Keyboard.dismiss();
        setQuery(line);
        setMapOpen(false);
        if (address.locationLat !== undefined && address.locationLng !== undefined) {
            moveTo({ latitude: address.locationLat, longitude: address.locationLng }, 'search', line, { zip: address.zip, city: address.city, state: address.state });
        } else {
            void geocode([address.street, address.city, address.state, address.zip].filter(Boolean).join(', '), 'search', line);
        }
    };

    const geocode = async (text: string, source: PickedPlace['source'], line: string, parsed?: Partial<PickedPlace>) => {
        if (!text) {
            appAlert(t('requestAssistance.locationMap.noAddressDetails'));
            return;
        }
        try {
            const results = await Location.geocodeAsync(text);
            if (results[0]) moveTo({ latitude: results[0].latitude, longitude: results[0].longitude }, source, line, parsed);
            else appAlert(t('requestAssistance.locationMap.coordsNotFound', { query: text }));
        } catch (e) {
            console.error('Geocoding failed', e);
            appAlert(t('requestAssistance.locationMap.resolveFailed'));
        }
    };

    const pickSaved = (a: Address) => {
        const line = `${a.street || ''}, ${a.city || ''}`.trim().replace(/^,\s*/, '');
        const parsed = { zip: a.zip ?? '', city: a.city ?? '', state: a.state ?? '' };
        setPickedId(a.id ?? null);
        setPickerOpen(false);
        setMapOpen(false);
        if (a.locationLat !== undefined && a.locationLng !== undefined) {
            moveTo({ latitude: a.locationLat, longitude: a.locationLng }, 'saved', line, parsed);
        } else {
            void geocode([a.street, a.city, a.state, a.zip].filter(Boolean).join(', '), 'saved', line, parsed);
        }
    };

    const useCurrent = async () => {
        setPickerOpen(false);
        setPickedId(null);
        const fix = await getCurrentPositionOrNull();
        if (!fix) {
            appAlert(t('requestAssistance.locationMap.unavailable'));
            return;
        }
        moveTo(fix.coords, 'current', t('requestAssistance.locationMap.myCurrentLocation'));
        suppressSync(1000);
        setMapOpen(true);
    };

    /** Opens the map on the place already chosen, to move the pin: the map's first region event must not replace it with a "custom location". */
    const adjustOnMap = () => {
        Keyboard.dismiss();
        suppressSync(1000);
        setMapOpen(true);
    };

    return (
        <View style={{ gap: 14 }}>
            <View ref={searchField} collapsable={false} style={{ zIndex: 50 }}>
                <AddressAutocomplete
                    value={query}
                    onChangeText={setQuery}
                    onSelect={handleSelectSearch}
                    onFocus={() => onSearchFocus?.(searchField.current)}
                    placeholder={t('requestAssistance.locationMap.searchAddress')}
                    containerClassName="bg-white border border-gray-200 rounded-xl"
                />
            </View>

            {!mapOpen ? null : loading || !region ? (
                <View className="h-64 justify-center items-center">
                    <ActivityIndicator size="large" color="#0047AB" />
                </View>
            ) : (
                <View className="h-72 rounded-xl overflow-hidden" style={{ borderWidth: 1.5, borderColor: '#D6E0F2' }}>
                    <MapView
                        style={{ flex: 1 }}
                        initialRegion={region}
                        region={region}
                        onPanDrag={() => {
                            placed.current = true;
                        }}
                        onRegionChangeComplete={(r) => {
                            if (suppress.current || !placed.current) return;
                            setRegion(r);
                            const coords = { latitude: r.latitude, longitude: r.longitude };
                            setMarker(coords);
                            void report(coords, 'search', t('requestAssistance.locationMap.customLocation'));
                        }}
                    >
                        {marker ? (
                            <Marker
                                coordinate={marker}
                                draggable
                                onDragEnd={(e) => {
                                    const coords = e.nativeEvent.coordinate;
                                    placed.current = true;
                                    setMarker(coords);
                                    suppressSync();
                                    void report(coords, 'search', t('requestAssistance.locationMap.customLocation'));
                                }}
                            />
                        ) : null}
                    </MapView>
                </View>
            )}

            {/* The chosen place is one selector: tapping it opens the saved addresses from below. */}
            <TouchableOpacity
                onPress={() => {
                    Keyboard.dismiss();
                    setPickerOpen(true);
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`${t('requestAssistance.locationMap.selectedLocationLabel')}: ${label}. ${t('requestAssistance.locationMap.change')}`}
                className="flex-row items-center bg-gray-50 p-4 rounded-xl border border-gray-100"
                style={{ gap: 12 }}
                testID="selected-location-card"
            >
                <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#E6EEFF' }}>
                    <MapPin size={22} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center justify-between mb-0.5">
                        <Text className="text-blue-900 font-outfit-bold">{t('requestAssistance.locationMap.selectedLocationLabel')}</Text>
                        <View className="flex-row items-center" style={{ gap: 2 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#1E56E3' }}>{t('requestAssistance.locationMap.change')}</Text>
                            <ChevronDown size={18} color="#1E56E3" />
                        </View>
                    </View>
                    <Text className="text-gray-900 font-outfit-semibold text-base" numberOfLines={2}>{label}</Text>
                </View>
            </TouchableOpacity>

            {!mapOpen ? (
                <TouchableOpacity onPress={adjustOnMap} accessibilityRole="button" activeOpacity={0.7} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 }} testID="adjust-on-map">
                    <MapPin size={16} color="#1E56E3" />
                    <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#1E56E3' }}>{t('requestAssistance.locationMap.adjustOnMap')}</Text>
                </TouchableOpacity>
            ) : null}

            <OwnerSheet visible={pickerOpen} title={t('requestAssistance.locationMap.pickTitle')} subtitle={t('requestAssistance.locationMap.pickSubtitle')} onClose={() => setPickerOpen(false)}>
                <View style={{ gap: 10 }} testID="location-picker">
                    <SheetOption icon={Navigation} title={t('requestAssistance.locationMap.myCurrentLocation')} selected={false} onPress={useCurrent} />
                    {addresses.map((a) => {
                        const line = `${a.street || ''}, ${a.city || ''}`.trim().replace(/^,\s*/, '');
                        const name = addressDisplayName(a, t) ?? (a.type === 'work' ? t('requestAssistance.locationMap.work') : t('requestAssistance.locationMap.home'));
                        return <SheetOption key={a.id ?? line} icon={a.type === 'work' ? Briefcase : Home} title={name} subtitle={line} selected={!!a.id && a.id === pickedId} onPress={() => pickSaved(a)} />;
                    })}
                </View>
            </OwnerSheet>
        </View>
    );
}
