import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { CollapsibleMap } from '@/components/ui/CollapsibleMap';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { TYPE } from '@/lib/ui/type';

// One quiet tone for the three figures: they are information, not alerts (colour is kept for what asks for attention elsewhere on the card).
const NEUTRAL_TILE = { bg: '#F4F7FC', label: '#6B7490', value: '#0B1530' } as const;
const TILE_TONES = { green: NEUTRAL_TILE, blue: NEUTRAL_TILE, amber: NEUTRAL_TILE } as const;

/** One figure of the strip: its label over its value, on a soft tint of its own. */
function Tile({ label, value, tone, testID, wrap }: { label: string; value: string; tone: keyof typeof TILE_TONES; testID?: string; /** A sentence instead of a figure: it takes two lines at a readable size, instead of shrinking to fit one. */ wrap?: boolean }) {
    const c = TILE_TONES[tone];
    return (
        <View style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.bg }} testID={testID}>
            <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: c.label }} numberOfLines={1}>{label.toUpperCase()}</Text>
            {wrap ? (
                <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: c.value }} numberOfLines={2}>{value}</Text>
            ) : (
                <Text className="font-outfit-bold text-lg" style={{ color: c.value }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{value}</Text>
            )}
        </View>
    );
}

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
                <CollapsibleMap latitude={request.locationLat as number} longitude={request.locationLng as number} seed={request.id} flush />
            ) : null}
            {/* Budget, distance and the time left: three tinted tiles in one row (money green, distance blue, time amber). */}
            <View className="flex-row" style={{ paddingTop: 12, paddingBottom: 14, paddingHorizontal: 20, gap: 8 }} testID="request-budget">
                <Tile label={t('dashboard.mechanic.budget')} tone="green" value={request.price ? `$${request.price}` : request.budget || t('scheduledProvider.awaitingQuote')} wrap={!request.price && !request.budget} />
                {request.distance ? <Tile label={t('requestDetail.distance')} tone="blue" value={request.distance} testID="request-distance" /> : null}
                {hoursLeft !== null ? <Tile label={t('scheduledProvider.closesShort')} tone="amber" value={t('scheduledProvider.hoursLeft', { count: hoursLeft })} testID="offers-left" /> : null}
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
