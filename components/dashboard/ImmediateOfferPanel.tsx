import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, Clock } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { FixedLocationMap } from '@/components/ui/FixedLocationMap';
import { useRequestRoute } from '@/hooks/useRequestRoute';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { TYPE } from '@/lib/ui/type';

/**
 * The bottom of an immediate request's card: the zone on a small map, how far it is and how long it would take, and then the one
 * action ("Send offer"), alone: a request is offered or left alone, there is no "Decline". What used to need a detail screen to see is
 * here, so offering is one tap and one confirmation instead of three steps.
 */
export function ImmediateOfferPanel({ request, onSend }: {
    request: AssistanceRequest;
    onSend: (request: AssistanceRequest, eta: string | null) => void;
}) {
    const { t } = useTranslation();
    const hasLocation = typeof request.locationLat === 'number' && typeof request.locationLng === 'number';
    const isVideo = request.type === 'videocall';
    // A video call is remote: no route, distance or ETA (its duration is a row of the card).
    const { distKm, etaText } = useRequestRoute(request.id, request.locationLat, request.locationLng, !isVideo);

    return (
        <View>
            {hasLocation && !isVideo ? (
                <View className="px-5 pb-1">
                    <FixedLocationMap latitude={request.locationLat as number} longitude={request.locationLng as number} approximate seed={request.id} height={110} />
                </View>
            ) : null}
            {!isVideo && (etaText || distKm !== null) ? (
                <View className="flex-row px-5 py-3" style={{ gap: 12 }}>
                    <View className="flex-1 flex-row items-center" style={{ gap: 10 }} testID="request-distance">
                        <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                            <ArrowUpRight size={20} color="#1E56E3" />
                        </View>
                        <View>
                            <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('requestDetail.distance')}</Text>
                            <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }}>{distKm !== null ? `${(distKm * 0.621371).toFixed(1)} mi` : '—'}</Text>
                        </View>
                    </View>
                    <View className="flex-1 flex-row items-center" style={{ gap: 10 }} testID="request-eta">
                        <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                            <Clock size={20} color="#1E56E3" />
                        </View>
                        <View>
                            <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('requestDetail.eta')}</Text>
                            <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }}>{etaText || '—'}</Text>
                        </View>
                    </View>
                </View>
            ) : null}

            <View className="gap-2 px-5 py-4 border-t border-gray-100">
                <TouchableOpacity onPress={() => onSend(request, isVideo ? null : etaText)} activeOpacity={0.8} accessibilityRole="button" testID="request-send-offer">
                    <LinearGradient
                        colors={['#10B981', '#047857']}
                        start={{ x: 0, y: 1 }}
                        end={{ x: 1, y: 0 }}
                        style={{ borderRadius: 14, minHeight: 56, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t(isVideo ? 'requestDetail.offerVideoCall' : 'requestDetail.confirmOffer')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </View>
    );
}
