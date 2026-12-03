import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, Clock, DollarSign } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { FixedLocationMap } from '@/components/ui/FixedLocationMap';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { TYPE } from '@/lib/ui/type';

/**
 * The bottom of a scheduled request's card in the technician's feed: the zone on a small map (a circle, never a pin), how far it is,
 * what is asked of them (a quote) and the one action, "Send quote", which opens the quote itself: no detail screen in between.
 */
export function ScheduledOfferPanel({ request, onSend }: { request: AssistanceRequest; onSend: (request: AssistanceRequest) => void }) {
    const { t } = useTranslation();
    const hasLocation = typeof request.locationLat === 'number' && typeof request.locationLng === 'number';
    // How long the request still takes quotes: until its offers window closes.
    const closes = request.offersCloseAt ? new Date(request.offersCloseAt) : null;
    const hoursLeft = closes && !isNaN(closes.getTime()) ? Math.max(0, Math.round((closes.getTime() - Date.now()) / 3600000)) : null;
    return (
        <View>
            {hasLocation ? (
                <View className="px-5 pb-1">
                    <FixedLocationMap latitude={request.locationLat as number} longitude={request.locationLng as number} approximate seed={request.id} height={110} />
                </View>
            ) : null}
            {request.distance ? (
                <View className="flex-row items-center px-5 py-3" style={{ gap: 10 }} testID="request-distance">
                    <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                        <ArrowUpRight size={20} color="#1E56E3" />
                    </View>
                    <View>
                        <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('requestDetail.distance')}</Text>
                        <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }}>{request.distance}</Text>
                    </View>
                </View>
            ) : null}
            <View className="flex-row items-center px-5 py-3" style={{ gap: 10 }} testID="request-budget">
                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                    <DollarSign size={20} color="#1E56E3" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('dashboard.mechanic.budget').toUpperCase()}</Text>
                    <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }}>{request.price ? `$${request.price}` : request.budget || t('scheduledProvider.awaitingQuote')}</Text>
                </View>
            </View>
            {hoursLeft !== null ? (
                <View className="flex-row items-center px-5 py-3" style={{ gap: 10 }}>
                    <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                        <Clock size={20} color="#1E56E3" />
                    </View>
                    <View className="flex-1">
                        <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('scheduledProvider.quoteCard.decidesLabel').toUpperCase()}</Text>
                        <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }} testID="offers-left">{t('scheduledProvider.hoursLeft', { count: hoursLeft })}</Text>
                    </View>
                </View>
            ) : null}
            <View className="gap-2 px-5 py-4 border-t border-gray-100">
                <TouchableOpacity onPress={() => onSend(request)} activeOpacity={0.8} accessibilityRole="button" testID="scheduled-send-quote">
                    <LinearGradient
                        colors={['#2B66F8', '#081E72']}
                        start={{ x: 0, y: 1 }}
                        end={{ x: 1, y: 0 }}
                        style={{ borderRadius: 14, minHeight: 56, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('scheduledProvider.sendQuoteButton')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </View>
    );
}
