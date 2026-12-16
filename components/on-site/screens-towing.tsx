import { TowTripMap } from '@/components/towing/TowTripMap';
import { openDirections } from '@/lib/maps/directions';
import type { TripMapData, TripPoint } from '@/lib/towing/tripMap';
import { TYPE } from '@/lib/ui/type';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { ActionBar, Body, Card, GhostButton, InfoRow, Intro, PrimaryButton } from './ui';

/**
 * The second stop of a tow: the vehicle is hooked up and the provider heads to the destination. The time the provider tapped "heading out" is
 * what the clock below counts from, and the owner follows the truck live while this is open. The route map and the miles repeat what the provider
 * saw before quoting, now with the pickup as the exact point (the provider is already there).
 */
export function ScreenTowRoute({ departedAt, pickup, trip, destinationAddress, destinationTbd, seed, onDelivered }: {
    /** ISO time the provider headed out to the destination, kept on the phone. */
    departedAt: string | null;
    pickup: TripPoint | null;
    trip: TripMapData | null;
    /** The destination as words, when the owner gave one. */
    destinationAddress: string | null;
    /** The destination is agreed on site: there is no address to show. */
    destinationTbd: boolean;
    seed: string;
    onDelivered: () => void;
}) {
    const { t } = useTranslation();
    const k = 'appointments.onSite.tow.route';
    const startedAt = React.useRef(departedAt ? new Date(departedAt).getTime() : Date.now());
    const [seconds, setSeconds] = React.useState(() => Math.max(0, Math.floor((Date.now() - startedAt.current) / 1000)));
    React.useEffect(() => {
        const id = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.now() - startedAt.current) / 1000))), 1000);
        return () => clearInterval(id);
    }, []);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    const target = trip ? { lat: trip.destination.latitude, lng: trip.destination.longitude, address: destinationAddress } : { address: destinationAddress };
    const canNavigate = !!trip || !!destinationAddress;
    const openMaps = () => void openDirections(target, t(`${k}.mapsFailed`));
    // The route's drive time counted from the moment the provider headed out: minutes left, and the clock time of arrival.
    const etaMinutes = trip?.minutes ?? null;
    const leftMinutes = etaMinutes !== null ? Math.max(0, etaMinutes - Math.floor(seconds / 60)) : null;
    const arrival = etaMinutes !== null ? new Date(startedAt.current + etaMinutes * 60_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
    return (
        <>
            <Body>
                <Intro eyebrow={t(`${k}.eyebrow`)} title={t(`${k}.title`)} subtitle={t(`${k}.subtitle`)} />
                <Card>
                    <InfoRow
                        icon="location-outline"
                        label={t(`${k}.destination`)}
                        value={destinationAddress ?? (destinationTbd ? t(`${k}.destinationTbd`) : t(`${k}.destinationNone`))}
                        last
                    />
                </Card>
                <LinearGradient
                    colors={['#2F6BFF', '#1E56E3', '#0B2A8E']}
                    locations={[0, 0.5, 1]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0.9, y: 1 }}
                    style={{ marginHorizontal: 16, marginTop: 14, borderRadius: 20, padding: 16 }}
                    testID="tow-route-timer"
                >
                    <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                    <View style={{ gap: 10, flexShrink: 1 }}>
                        <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' }} />
                            <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#FFFFFF' }}>{t(`${k}.badge`)}</Text>
                        </View>
                        <View>
                            <Text className="font-outfit-bold" style={{ fontSize: 48, lineHeight: 54, letterSpacing: -1, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{mm}:{ss}</Text>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{t(`${k}.timerLabel`)}</Text>
                        </View>
                    </View>
                    {leftMinutes !== null ? (
                        <View style={{ alignItems: 'flex-end', gap: 2 }} testID="tow-route-eta">
                            <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.2, color: 'rgba(255,255,255,0.8)' }}>{t(`${k}.eta`)}</Text>
                            <Text className="font-outfit-bold" style={{ fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: '#FFFFFF' }}>{t(`${k}.etaMinutes`, { minutes: leftMinutes })}</Text>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.85)' }}>{t(`${k}.etaArrival`, { time: arrival })}</Text>
                        </View>
                    ) : null}
                    </View>
                </LinearGradient>
                {pickup && trip ? (
                    <View style={{ marginHorizontal: 16, marginTop: 14 }}>
                        <TowTripMap pickup={pickup} trip={trip} seed={seed} height={190} exact onOpenMaps={canNavigate ? openMaps : undefined} />
                    </View>
                ) : canNavigate ? (
                    <View style={{ marginHorizontal: 16, marginTop: 14 }}>
                        <GhostButton label={t(`${k}.openMaps`)} onPress={openMaps} testID="tow-route-maps" />
                    </View>
                ) : null}
            </Body>
            <ActionBar>
                <PrimaryButton label={t(`${k}.delivered`)} onPress={onDelivered} testID="tow-route-delivered" />
            </ActionBar>
        </>
    );
}
