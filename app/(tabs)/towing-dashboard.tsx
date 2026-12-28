import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SC, WizardHeader } from '@/components/scheduled/ui';
import { TowingDashboardView } from '@/components/towing/TowingDashboardView';
import { TOWING_OPERATION_ON } from '@/lib/towing/operation';

/** The tow dashboard as its own screen (the setup's last step lands here); with the account running as a tow provider it is the Dashboard tab. */
export default function TowingDashboardScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    if (!TOWING_OPERATION_ON) return <Redirect href={'/towing-onboarding' as never} />;
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/dashboard' as never));
    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }}>
            <WizardHeader title={t('towingDashboard.title')} onBack={leave} />
            <TowingDashboardView />
        </View>
    );
}
