import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openDirections } from '@/lib/maps/directions';
import { MAP_PROVIDER } from '@/lib/maps/provider';
import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';
import { TYPE } from '@/lib/ui/type';
import { OS } from './ui';

export interface DirectionsStore { name: string; address: string; latitude: number; longitude: number }

const floating = { backgroundColor: 'rgba(255,255,255,0.95)', shadowColor: '#0E2F8A', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 };

/**
 * The store on a map in a card over the dimmed screen (the same card as the technician's route on the owner's screen): it does not open a
 * new screen, tapping outside closes it, and "Open in Maps" inside hands the route to the maps app.
 */
function StoreMapSheet({ store, onClose }: { store: DirectionsStore; onClose: () => void }) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const mapRef = React.useRef<MapView | null>(null);
    const here = { latitude: store.latitude, longitude: store.longitude };
    const recenter = () => mapRef.current?.animateToRegion({ ...here, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 300);

    return (
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', paddingHorizontal: 16, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 56 }} testID="store-map-sheet">
            {/* The dimmed app behind the card: a tap there closes it. */}
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} testID="store-map-backdrop" />
            <View style={{ flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#fff', shadowColor: '#0E2F8A', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: OS.borderSoft }}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: OS.text }} numberOfLines={1}>{store.name}</Text>
                        {store.address ? <Text className="font-outfit-regular" style={{ ...TYPE.caption, color: OS.muted }} numberOfLines={1}>{store.address}</Text> : null}
                    </View>
                    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('a11y.close')} hitSlop={8} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F4F9' }} testID="store-map-close">
                        <Ionicons name="close" size={20} color={OS.text} />
                    </Pressable>
                </View>
                <View style={{ flex: 1, backgroundColor: '#E8EDF5' }}>
                    <MapView provider={MAP_PROVIDER} ref={mapRef} style={{ flex: 1 }} toolbarEnabled={false} showsCompass={false} showsUserLocation initialRegion={{ ...here, latitudeDelta: 0.02, longitudeDelta: 0.02 }}>
                        <Marker coordinate={here} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
                            <Ionicons name="location" size={34} color="#CF6B6B" />
                        </Marker>
                    </MapView>
                    <View style={{ position: 'absolute', bottom: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Pressable
                            onPress={() => void openDirections({ address: store.address, lat: store.latitude, lng: store.longitude }, t('appointments.detail.info.mapsFailed'))}
                            accessibilityRole="link"
                            style={[floating, { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 100 }]}
                            testID="store-map-open-in-maps"
                        >
                            <Ionicons name="navigate-outline" size={20} color={OS.blue} />
                            <Text className="font-outfit-bold" style={{ fontSize: 16, color: OS.blue }}>{t('appointments.ownerAccepted.openInMaps')}</Text>
                        </Pressable>
                        <Pressable onPress={recenter} accessibilityRole="button" accessibilityLabel={t('appointments.ownerAccepted.recenter')} style={[floating, { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }]} testID="store-map-recenter">
                            <Ionicons name="locate-outline" size={21} color={OS.blue} />
                        </Pressable>
                    </View>
                </View>
            </View>
        </View>
    );
}

/**
 * "Directions" for a store: opens the store on a map in a card over the screen, with "Open in Maps" inside. A store without a position
 * (typed by hand) has no map to show, so it goes straight to the maps app by its address.
 */
export function StoreDirectionsButton({ store }: { store: DirectionsStore }) {
    const { t } = useTranslation();
    const [open, setOpen] = React.useState(false);
    const hasPosition = Math.abs(store.latitude) > 0.0001 || Math.abs(store.longitude) > 0.0001;
    const press = () => {
        if (hasPosition) setOpen(true);
        else void openDirections({ address: store.address }, t('appointments.detail.info.mapsFailed'));
    };
    return (
        <>
            <TouchableOpacity onPress={press} accessibilityRole="button" className="flex-row items-center px-3 py-2" style={{ gap: 6, minHeight: 36, borderRadius: 12, backgroundColor: OS.blueSoft }} testID="store-directions">
                <Ionicons name="navigate-outline" size={16} color={OS.blue} />
                <Text className="font-outfit-bold text-[13px]" style={{ color: OS.blue }}>{t('appointments.onSite.buyParts.directions')}</Text>
            </TouchableOpacity>
            <Modal supportedOrientations={MODAL_ORIENTATIONS} visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
                <StoreMapSheet store={store} onClose={() => setOpen(false)} />
            </Modal>
        </>
    );
}
