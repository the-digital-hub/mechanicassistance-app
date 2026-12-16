import { LinearGradient } from 'expo-linear-gradient';
import { Car, Clock, Flag, Gauge, Lock, Route } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import { DismissRequestButton } from '@/components/dashboard/RequestDismiss';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { timeAgo } from '@/lib/towing/timeAgo';
import { towingTrip } from '@/lib/towing/trip';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { TYPE } from '@/lib/ui/type';

const CARD_SHADOW = { shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 6 };

/**
 * One open towing request, in the technician's card: the kind in a tile with how long ago it was posted (and the X that hides it), then
 * a row each for the vehicle, how it can be moved, where it goes and the pickup, whose street stays hidden until the request is taken.
 * Under it the primary button and the soft one, as in the technician's feed. What the provider can do with the request is decided by
 * the screen that shows it (`onOpen`), and hiding it by `onDismiss`.
 */
export function TowingRequestCard({ item, own = false, onOpen, onDismiss }: { item: AssistanceRequest; /** The provider's own request (they are an owner too): tagged, so it is not taken for someone else's. */ own?: boolean; onOpen: () => void; onDismiss: () => void }) {
    const { t } = useTranslation();
    const trip = towingTrip(item.towingDetails);
    // The street is hidden: only the city, state and zip show, as for the technician.
    const addressParts = String(localizedAddress(item.address, t) || '').split(',').map((p) => p.trim()).filter(Boolean);
    const area = addressParts.slice(1).join(', ');
    // The address often already ends with the zip: it is only added when it is not there.
    const cityLine = addressParts.length > 1 ? `${area}${item.zip && !area.includes(item.zip) ? ` · ${item.zip}` : ''}` : addressParts[0] ?? '';
    const ago = timeAgo(item.createdAt || item.date || item.updatedAt, t);
    const destination = trip?.destination?.kind === 'address' ? trip.destination.address : trip?.destination?.kind === 'tbd' ? t('towingDashboard.requests.destinationTbd') : null;
    const route = trip?.miles && trip?.minutes ? t('towingDashboard.requests.routeValue', { miles: trip.miles, minutes: trip.minutes }) : trip?.miles ? t('towingDashboard.requests.routeMiles', { miles: trip.miles }) : null;
    const condition = item.vehicleCondition ? t(`requestAssistance.vehicleInformation.condition.${item.vehicleCondition}`, { defaultValue: item.vehicleCondition }) : null;

    return (
        <View className="bg-white rounded-3xl" style={CARD_SHADOW} testID={`towing-request-${item.id}`}>
            <View className="px-5 py-3.5 flex-row items-center border-b border-gray-100">
                <View className="w-12 h-12 rounded-2xl items-center justify-center mr-4" style={{ backgroundColor: '#DBEAFE' }}>
                    <TowTruckIcon size={24} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                        <Text className="text-gray-900 font-outfit-bold text-lg" numberOfLines={1}>{t('towingDashboard.requests.kind')}</Text>
                        {own ? (
                            <View className="px-2 py-0.5 rounded-md" style={{ backgroundColor: '#E6EAF2' }} testID={`towing-request-own-${item.id}`}>
                                <Text className="font-outfit-bold text-[12px]" style={{ color: '#4A5470' }}>{t('towingDashboard.requests.own')}</Text>
                            </View>
                        ) : null}
                        {item.type === 'immediate' ? (
                            <View className="px-2 py-0.5 rounded-md" style={{ backgroundColor: '#FBEDED' }}>
                                <Text className="font-outfit-bold text-[12px] tracking-widest" style={{ color: '#CF6B6B' }}>{t('dashboard.mechanic.urgent')}</Text>
                            </View>
                        ) : null}
                    </View>
                    {ago ? (
                        <View className="flex-row items-center gap-1 mt-1">
                            <Clock size={13} color="#9CA3AF" />
                            <Text className="text-gray-500 font-outfit-regular text-sm">{ago}</Text>
                            {item.refCode ? <Text className="text-gray-400 font-outfit-medium text-sm">· {item.refCode}</Text> : null}
                        </View>
                    ) : null}
                </View>
                <DismissRequestButton onPress={onDismiss} />
            </View>

            {/* The condition rides under the vehicle and the route under the destination: four rows became two, the card keeps what it said. */}
            <CardRow compact icon={Car} label={t('dashboard.mechanic.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{item.car || t('towingDashboard.requests.unknownVehicle')}</Text>
                {condition ? (
                    <View className="flex-row items-center mt-0.5" style={{ gap: 5 }}>
                        <Gauge size={13} color="#6B7490" />
                        <Text className="font-outfit-regular text-sm text-[#6B7490]" testID={`towing-request-condition-${item.id}`}>{condition}</Text>
                    </View>
                ) : null}
            </CardRow>
            {destination || route || trip?.truckType ? (
                <CardRow compact icon={destination ? Flag : Route} label={destination ? t('towingDashboard.requests.destination') : t('towingDashboard.requests.routeLabel')}>
                    {destination ? <Text className="font-outfit-bold text-base text-gray-900">{destination}</Text> : route ? <Text className="font-outfit-bold text-base text-gray-900">{route}</Text> : null}
                    {destination && route ? <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{route}</Text> : null}
                    {trip?.truckType ? <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{t('towingDashboard.requests.truckValue', { truck: trip.truckType })}</Text> : null}
                </CardRow>
            ) : null}

            <View className="flex-row px-5 py-3">
                <View className="w-10 h-10 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                    <Lock size={18} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-1">{t('towingDashboard.requests.pickup')}</Text>
                    <View className="h-3.5 rounded-md mb-1" style={{ backgroundColor: '#E5E7EB', width: '75%' }} />
                    {cityLine ? <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text> : null}
                    {item.distance ? <Text className="font-outfit-medium text-sm text-gray-900 mt-0.5">{t('towingDashboard.requests.away', { distance: item.distance })}</Text> : null}
                    <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{t('dashboard.mechanic.addressUnlock')}</Text>
                </View>
            </View>

            <View className="gap-2.5 px-5 py-3.5 border-t border-gray-100">
                <TouchableOpacity onPress={onOpen} activeOpacity={0.8} accessibilityRole="button" testID={`towing-request-open-${item.id}`}>
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('dashboard.mechanic.viewRequest')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity className="rounded-[14px] items-center justify-center" style={{ minHeight: 52, backgroundColor: '#E6EAF2' }} activeOpacity={0.8} onPress={onDismiss} accessibilityRole="button" testID={`towing-request-skip-${item.id}`}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('towingDashboard.requests.skip')}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}
