import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { SC } from '@/components/scheduled/ui';
import { EmptyRequestsCard } from '@/components/ui/EmptyRequestsCard';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { TYPE } from '@/lib/ui/type';

/** The Requests tab of a locksmith provider: the same badge, title and line as the others, and what is coming (the open requests are not built yet). */
export function LocksmithRequestsView() {
    const { t } = useTranslation();
    const tabInset = useTabBarInset();
    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="locksmith-requests">
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 + tabInset }} showsVerticalScrollIndicator={false}>
                <View style={{ marginTop: 8 }}>
                    <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t('locksmithDashboard.tab.badge')}</Text>
                    </View>
                </View>
                <Text className="text-gray-900 font-outfit-bold mb-3" style={TYPE.screenTitle}>{t('locksmithDashboard.tab.title')}</Text>
                <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t('locksmithDashboard.tab.subtitle')}</Text>
                <EmptyRequestsCard testID="locksmith-requests-empty" title={t('locksmithDashboard.requests.empty')} body={t('locksmithDashboard.requests.emptySub')} />
            </ScrollView>
        </View>
    );
}
