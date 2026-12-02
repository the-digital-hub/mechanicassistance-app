import { Clock } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

/** "47 h left": how long a scheduled request still takes quotes (until its offers window closes). Nothing when the request has no deadline. */
export function OffersLeftPill({ offersCloseAt }: { offersCloseAt?: string | null }) {
    const { t } = useTranslation();
    const closes = offersCloseAt ? new Date(offersCloseAt) : null;
    if (!closes || isNaN(closes.getTime())) return null;
    const hours = Math.max(0, Math.round((closes.getTime() - Date.now()) / 3600000));
    return (
        <View className="flex-row items-center" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: '#F1F4FA' }} testID="offers-left">
            <Clock size={12} color="#6B7490" />
            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: '#6B7490' }}>{t('scheduledProvider.hoursLeft', { count: hours })}</Text>
        </View>
    );
}
