import { LinearGradient } from 'expo-linear-gradient';
import { Car, Clock, KeyRound, Lock, ShieldAlert, Siren } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import { DismissRequestButton } from '@/components/dashboard/RequestDismiss';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { locksmithDetailsOf } from '@/lib/locksmith/request';
import { timeAgo } from '@/lib/towing/timeAgo';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { TYPE } from '@/lib/ui/type';

const CARD_SHADOW = { shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 6 };

/**
 * One open locksmith request, in the same card as the tow and technician feeds: the kind in a tile with how long ago it was posted (and the X
 * that hides it), a row for what happened and one for the vehicle, then the place, whose street stays hidden until the request is taken.
 * Someone who may be trapped inside is flagged in red. The gradient button opens the request to quote it (`onOpen`, which is where the setup
 * gate speaks); the soft button hides it, as in the other feeds.
 */
export function LocksmithRequestCard({ item, own = false, onOpen, onDismiss }: { item: AssistanceRequest; /** The provider's own request (they are an owner too): tagged, so it is not taken for someone else's. */ own?: boolean; onOpen: () => void; onDismiss: () => void }) {
    const { t } = useTranslation();
    const details = locksmithDetailsOf(item);
    // The street is hidden: only the city, state and zip show, as for the technician.
    const addressParts = String(localizedAddress(item.address, t) || '').split(',').map((p) => p.trim()).filter(Boolean);
    const area = addressParts.slice(1).join(', ');
    const cityLine = addressParts.length > 1 ? `${area}${item.zip && !area.includes(item.zip) ? ` · ${item.zip}` : ''}` : addressParts[0] ?? '';
    const ago = timeAgo(item.createdAt || item.date || item.updatedAt, t);
    // The situation is shown only when it is known: a row that says "Locksmith service" says nothing the card does not already.
    const situation = details ? t(`locksmith.situation.options.${details.situation}.title`, { defaultValue: '' }) : '';

    return (
        <View className="bg-white rounded-3xl" style={CARD_SHADOW} testID={`locksmith-request-${item.id}`}>
            <View className="px-5 py-3.5 flex-row items-center border-b border-gray-100">
                <View className="w-12 h-12 rounded-2xl items-center justify-center mr-4" style={{ backgroundColor: '#DBEAFE' }}>
                    <KeyRound size={24} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                        <Text className="text-gray-900 font-outfit-bold text-lg" numberOfLines={1}>{t('locksmithDashboard.list.kind')}</Text>
                        {own ? (
                            <View className="px-2 py-0.5 rounded-md" style={{ backgroundColor: '#E6EAF2' }} testID={`locksmith-request-own-${item.id}`}>
                                <Text className="font-outfit-bold text-[12px]" style={{ color: '#4A5470' }}>{t('locksmithDashboard.list.own')}</Text>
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

            {situation ? (
                <CardRow compact icon={ShieldAlert} label={t('locksmithDashboard.list.situation')}>
                    <Text className="font-outfit-bold text-base text-gray-900" testID={`locksmith-request-situation-${item.id}`}>{situation}</Text>
                    {details?.lifeRiskDetected ? (
                        <View className="flex-row items-center mt-1 self-start px-2 py-0.5 rounded-md" style={{ gap: 5, backgroundColor: '#FBEDED' }} testID={`locksmith-request-risk-${item.id}`}>
                            <Siren size={13} color="#CF6B6B" />
                            <Text className="font-outfit-bold text-[13px]" style={{ color: '#CF6B6B' }}>{t('locksmithDashboard.list.lifeRisk')}</Text>
                        </View>
                    ) : null}
                </CardRow>
            ) : null}
            <CardRow compact icon={Car} label={t('locksmithDashboard.list.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{item.car || t('locksmithDashboard.list.unknownVehicle')}</Text>
            </CardRow>

            <View className="flex-row px-5 py-3">
                <View className="w-10 h-10 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                    <Lock size={18} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-1">{t('locksmithDashboard.list.pickup')}</Text>
                    <View className="h-3.5 rounded-md mb-1" style={{ backgroundColor: '#E5E7EB', width: '75%' }} />
                    {cityLine ? <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text> : null}
                    {item.distance ? <Text className="font-outfit-medium text-sm text-gray-900 mt-0.5">{t('locksmithDashboard.list.away', { distance: item.distance })}</Text> : null}
                    <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{t('dashboard.mechanic.addressUnlock')}</Text>
                </View>
            </View>

            <View className="gap-2.5 px-5 py-3.5 border-t border-gray-100">
                <TouchableOpacity onPress={onOpen} activeOpacity={0.8} accessibilityRole="button" testID={`locksmith-request-open-${item.id}`}>
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('dashboard.mechanic.viewRequest')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity className="rounded-[14px] items-center justify-center" style={{ minHeight: 52, backgroundColor: '#E6EAF2' }} activeOpacity={0.8} onPress={onDismiss} accessibilityRole="button" testID={`locksmith-request-skip-${item.id}`}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('locksmithDashboard.list.skip')}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}
