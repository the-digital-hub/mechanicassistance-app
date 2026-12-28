import { approximateArea } from '@/lib/maps/approximateLocation';
import { MAP_PROVIDER } from '@/lib/maps/provider';
import type { TripMapData, TripPoint } from '@/lib/towing/tripMap';
import { TYPE } from '@/lib/ui/type';
import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';

interface TowTripMapProps {
    pickup: TripPoint;
    trip: TripMapData;
    /** Stable per request: the pickup zone never moves between views. */
    seed: string;
    height?: number;
    /** The pickup is the exact point (the provider is already there): no zone around it. */
    exact?: boolean;
    /** A button inside the map (top right) that opens the route in the phone's maps app. */
    onOpenMaps?: () => void;
}

const BLUE = '#1E56E3';
const RED = '#E5394E';

/**
 * The provider's view of the tow before accepting: the pickup as an approximate zone (the exact point unlocks on accept), the destination
 * as a pin, a dashed line between them and the miles of the drive underneath. Frozen like the other detail maps: it takes no touches.
 */
export function TowTripMap({ pickup, trip, seed, height = 200, exact = false, onOpenMaps }: TowTripMapProps) {
    const { t } = useTranslation();
    const area = useMemo(() => approximateArea(pickup.latitude, pickup.longitude, seed), [pickup.latitude, pickup.longitude, seed]);
    const from = exact ? { latitude: pickup.latitude, longitude: pickup.longitude } : { latitude: area.latitude, longitude: area.longitude };
    const region = useMemo(() => {
        const latSpan = Math.abs(trip.destination.latitude - from.latitude);
        const lngSpan = Math.abs(trip.destination.longitude - from.longitude);
        return {
            latitude: (trip.destination.latitude + from.latitude) / 2,
            longitude: (trip.destination.longitude + from.longitude) / 2,
            latitudeDelta: Math.max(latSpan * 1.7, 0.03),
            longitudeDelta: Math.max(lngSpan * 1.7, 0.03),
        };
    }, [trip.destination.latitude, trip.destination.longitude, from.latitude, from.longitude]);

    return (
        <View testID="tow-trip-map">
            <View style={{ position: 'relative' }}>
            <View pointerEvents="none" style={{ height, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#EEF2FA' }}>
                <MapView
                    provider={MAP_PROVIDER}
                    style={{ flex: 1 }}
                    initialRegion={region}
                    region={region}
                    scrollEnabled={false}
                    zoomEnabled={false}
                    rotateEnabled={false}
                    pitchEnabled={false}
                    toolbarEnabled={false}
                    showsCompass={false}
                    showsPointsOfInterests={false}
                    showsBuildings={false}
                >
                    <Polyline coordinates={[from, trip.destination]} strokeColor={BLUE} strokeWidth={3} lineDashPattern={[10, 8]} />
                    {exact ? (
                        <Marker coordinate={from} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: BLUE, borderWidth: 3, borderColor: '#FFFFFF' }} />
                        </Marker>
                    ) : (
                        <Circle center={from} radius={area.radiusMeters} strokeColor="rgba(30,86,227,0.55)" fillColor="rgba(30,86,227,0.16)" strokeWidth={2} />
                    )}
                    <Marker coordinate={trip.destination} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
                        <Ionicons name="location" size={30} color={RED} />
                    </Marker>
                </MapView>
            </View>
            {onOpenMaps ? (
                <TouchableOpacity
                    onPress={onOpenMaps}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    className="flex-row items-center"
                    style={{ position: 'absolute', top: 10, right: 10, gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: '#FFFFFF', shadowColor: '#0B1B4D', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}
                    testID="tow-trip-open-maps"
                >
                    <Ionicons name="navigate" size={16} color={BLUE} />
                    <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: BLUE }}>{t('requestDetail.tripOpenMaps')}</Text>
                </TouchableOpacity>
            ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: BLUE }} />
                    <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: '#6B7490' }}>{t(exact ? 'requestDetail.tripPickupExact' : 'requestDetail.tripPickup')}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="location" size={14} color={RED} />
                    <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: '#6B7490' }}>{t('requestDetail.tripDestination')}</Text>
                </View>
            </View>
            {/* The distance is what the provider prices the quote on: a block of its own, the miles as big as anything on the screen. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: '#EAF1FF', borderWidth: 1, borderColor: '#D6E4FF', gap: 14 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="navigate" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text className="font-outfit-semibold" style={{ fontSize: 12, letterSpacing: 1.2, color: '#4A5470' }}>{t('requestDetail.tripDistance')}</Text>
                    <Text className="font-outfit-bold" style={{ fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: BLUE }} testID="tow-trip-miles">{t('requestDetail.tripMiles', { miles: trip.miles })}</Text>
                    <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: '#4A5470' }}>
                        {trip.kind === 'road'
                            ? trip.minutes ? t('requestDetail.tripRoadMinutes', { minutes: trip.minutes }) : t('requestDetail.tripRoad')
                            : t('requestDetail.tripStraight')}
                    </Text>
                </View>
            </View>
        </View>
    );
}
