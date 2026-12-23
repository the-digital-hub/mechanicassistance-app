import { Landmark, MinusCircle, Send } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

import type { Payout } from '@/lib/dao/interfaces';
import { formatMoney } from '@/lib/payments/paymentSource';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';

const K = 'payments.payouts';

/** Transfers already sent to the mechanic's Stripe account. */
export function PayoutHistory({ payouts, account, onSetup }: {
    payouts: Payout[] | null;
    /** The payout account: while it cannot receive money yet, an empty history explains how to set it up instead of just saying "none". */
    account?: { ready: boolean; started: boolean } | null;
    onSetup?: () => void;
}) {
    const { t, i18n } = useTranslation();

    return (
        <View className="mt-6" testID="payout-history">
            <Text className="text-gray-900 font-outfit-semibold text-lg mb-2">{t(`${K}.title`)}</Text>
            {payouts === null ? (
                <ActivityIndicator color="#0047AB" />
            ) : payouts.length === 0 && account && !account.ready && onSetup ? (
                <View className="rounded-2xl bg-white px-4 py-4" style={{ borderWidth: 1, borderColor: '#DCE6FB', gap: 12 }} testID="payout-setup-empty">
                    <View className="flex-row items-center" style={{ gap: 10 }}>
                        <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: '#E9F1FF' }}>
                            <Landmark size={19} color="#0047AB" />
                        </View>
                        <Text className="flex-1 font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: '#0B1530' }}>{t(`${K}.setupTitle`)}</Text>
                    </View>
                    {(['setupStep1', 'setupStep2', 'setupStep3'] as const).map((key, i) => (
                        <View key={key} className="flex-row items-start" style={{ gap: 10 }}>
                            <View className="items-center justify-center" style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#E9F1FF', marginTop: 1 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 12, color: '#0047AB' }}>{i + 1}</Text>
                            </View>
                            <Text className="flex-1 font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#4B5563' }}>{t(`${K}.${key}`)}</Text>
                        </View>
                    ))}
                    <TouchableOpacity onPress={onSetup} activeOpacity={0.85} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 50, borderRadius: 14, backgroundColor: '#2B66F8', marginTop: 2 }} testID="payout-setup-button">
                        <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#FFFFFF' }}>{t(account.started ? 'payments.account.continue' : 'payments.account.connect')}</Text>
                    </TouchableOpacity>
                </View>
            ) : payouts.length === 0 ? (
                <View className="flex-row items-center rounded-2xl px-4 py-4" style={{ gap: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#BFD3F5' }}>
                    <MinusCircle size={20} color="#6B7280" />
                    <Text className="font-outfit-regular text-sm text-gray-500">{t(`${K}.empty`)}</Text>
                </View>
            ) : (
                payouts.map((p) => (
                    <View key={p.id} className="flex-row items-center bg-white rounded-2xl px-4 py-3 mb-2 border" style={{ gap: 10, borderColor: '#E1EAFB' }}>
                        <View className="w-9 h-9 rounded-full items-center justify-center" style={{ backgroundColor: '#DCFCE7' }}>
                            <Send size={16} color="#15803D" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-semibold text-sm text-gray-900">{formatLocalDateTime(p.createdAt, i18n.language)}</Text>
                            <Text className="font-outfit-regular text-[13px] text-gray-500">{t(`${K}.services`, { count: p.earningsCount })}</Text>
                        </View>
                        <Text className="font-outfit-bold text-base" style={{ color: '#15803D' }}>
                            {formatMoney(p.amount)}
                        </Text>
                    </View>
                ))
            )}
        </View>
    );
}
