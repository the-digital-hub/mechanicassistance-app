import { LinearGradient } from 'expo-linear-gradient';
import { Car, Clock, DollarSign, KeyRound, Lock, Send } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { timeAgo } from '@/lib/towing/timeAgo';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { TYPE } from '@/lib/ui/type';

const CARD_SHADOW = { shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 6 };

/**
 * A locksmith request this provider already quoted, under "Your quotes": the vehicle, the area (the street stays hidden until the owner picks
 * them), the amount and arrival they sent in a block of its own, and that the owner has not decided yet. One button: the request. The same card
 * as the tow provider's, with the locksmith's icon; the quote words are shared (they say nothing about the service).
 */
export function LocksmithQuoteCard({ item, onOpen }: { item: AssistanceRequest; onOpen: () => void }) {
    const { t } = useTranslation();
    const quote = item.myQuote;
    const addressParts = String(localizedAddress(item.address, t) || '').split(',').map((p) => p.trim()).filter(Boolean);
    const area = addressParts.slice(1).join(', ');
    const cityLine = addressParts.length > 1 ? `${area}${item.zip && !area.includes(item.zip) ? ` · ${item.zip}` : ''}` : addressParts[0] ?? '';
    const sent = timeAgo(quote?.createdAt ?? undefined, t);
    const price = quote?.price ? `$${Number(quote.price).toFixed(2)}` : null;

    return (
        <View className="bg-white rounded-3xl" style={CARD_SHADOW} testID={`locksmith-quote-${item.id}`}>
            <View className="px-5 py-3.5 flex-row items-center border-b border-gray-100">
                <View className="w-12 h-12 rounded-2xl items-center justify-center mr-4" style={{ backgroundColor: '#DBEAFE' }}>
                    <KeyRound size={24} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                        <Text className="text-gray-900 font-outfit-bold text-lg" numberOfLines={1}>{t('locksmithDashboard.list.kind')}</Text>
                        <View className="px-2 py-0.5 rounded-md" style={{ backgroundColor: '#EAF1FF' }}>
                            <Text className="font-outfit-bold text-[13px]" style={{ color: '#1E56E3' }}>{t('towingDashboard.quoteCard.sent')}</Text>
                        </View>
                    </View>
                    {sent || item.refCode ? (
                        <View className="flex-row items-center gap-1 mt-1">
                            <Clock size={13} color="#9CA3AF" />
                            <Text className="text-gray-500 font-outfit-regular text-sm">{sent ? t('towingDashboard.quoteCard.sentAt', { when: sent }) : ''}</Text>
                            {item.refCode ? <Text className="text-gray-400 font-outfit-medium text-sm">{sent ? '· ' : ''}{item.refCode}</Text> : null}
                        </View>
                    ) : null}
                </View>
            </View>

            <CardRow compact icon={Car} label={t('dashboard.mechanic.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{item.car || t('locksmithDashboard.list.unknownVehicle')}</Text>
            </CardRow>

            <View className="flex-row px-5 py-3">
                <View className="w-10 h-10 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                    <Lock size={18} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-1">{t('locksmithDashboard.list.pickup')}</Text>
                    {cityLine ? <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text> : null}
                    <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{t('dashboard.mechanic.addressUnlock')}</Text>
                </View>
            </View>

            {/* What was sent, in a block of its own: the amount big, the arrival under it, and that nobody has chosen yet. */}
            <View className="mx-5 mb-4 rounded-2xl p-4" style={{ backgroundColor: '#F4F8FF', borderWidth: 1, borderColor: '#E1EAFB' }} testID={`locksmith-quote-amount-${item.id}`}>
                <View className="flex-row items-center" style={{ gap: 8 }}>
                    <DollarSign size={16} color="#1E56E3" />
                    <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490' }}>{t('towingDashboard.quoteCard.yourQuote')}</Text>
                </View>
                <Text className="font-outfit-bold" style={{ fontSize: 30, lineHeight: 36, color: '#0B1530', marginTop: 4 }}>{price ?? '—'}</Text>
                {quote?.eta ? <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: '#4A5470', marginTop: 2 }}>{t('towingDashboard.quoteCard.arrives', { eta: quote.eta })}</Text> : null}
                <View className="flex-row items-center self-start mt-3 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#FFF7EC', gap: 6 }}>
                    <Send size={12} color="#8A5A12" />
                    <Text className="font-outfit-semibold" style={{ fontSize: 13, color: '#8A5A12' }}>{t('towingDashboard.quoteCard.waiting')}</Text>
                </View>
            </View>

            <View className="px-5 py-3.5 border-t border-gray-100">
                <TouchableOpacity onPress={onOpen} activeOpacity={0.8} accessibilityRole="button" testID={`locksmith-quote-open-${item.id}`}>
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('towingDashboard.quoteCard.view')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </View>
    );
}
