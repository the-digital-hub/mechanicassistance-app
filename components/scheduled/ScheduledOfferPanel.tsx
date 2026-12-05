import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { CollapsibleMap } from '@/components/ui/CollapsibleMap';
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
                <CollapsibleMap latitude={request.locationLat as number} longitude={request.locationLng as number} seed={request.id} />
            ) : null}
            {/* Budget, distance and the time left, in one strip. */}
            <View className="flex-row border-t border-gray-100" style={{ paddingVertical: 14, paddingHorizontal: 20, gap: 12 }} testID="request-budget">
                <View style={{ flex: 1 }}>
                    <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('dashboard.mechanic.budget').toUpperCase()}</Text>
                    <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{request.price ? `$${request.price}` : request.budget || t('scheduledProvider.awaitingQuote')}</Text>
                </View>
                {request.distance ? (
                    <View style={{ flex: 1 }} testID="request-distance">
                        <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('requestDetail.distance')}</Text>
                        <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{request.distance}</Text>
                    </View>
                ) : null}
                {hoursLeft !== null ? (
                    <View style={{ flex: 1 }}>
                        <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }} numberOfLines={1}>{t('scheduledProvider.closesShort').toUpperCase()}</Text>
                        <Text className="font-outfit-bold text-lg" style={{ color: '#0B1530' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} testID="offers-left">{t('scheduledProvider.hoursLeft', { count: hoursLeft })}</Text>
                    </View>
                ) : null}
            </View>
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
