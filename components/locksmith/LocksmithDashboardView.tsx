import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Building2 } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { SectionTitle } from '@/components/dashboard/MechanicHomeBlocks';
import { SC } from '@/components/scheduled/ui';
import { EmptyRequestsCard } from '@/components/ui/EmptyRequestsCard';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { useUser } from '@/context/UserContext';
import { ProviderVerticalProvider } from '@/lib/providers/vertical';
import { setupProgress } from '@/lib/towing/setupProgress';
import { greetingKey } from '@/lib/towing/timeAgo';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { TYPE } from '@/lib/ui/type';

const CARD = { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E4EAF5' };

function Dashboard() {
    const { t } = useTranslation();
    const router = useRouter();
    const tabInset = useTabBarInset();
    const { user } = useUser();
    // Reads the locksmith's own business: the provider it runs under is the locksmith.
    const { snapshot, summary } = useTowingOnboarding();
    const progress = setupProgress(snapshot, summary);
    const firstName = user?.name ? user.name.split(' ')[0] : '';
    // The welcome names the business too: it is the company that is ready to work, not only the person.
    const company = snapshot?.organization?.name?.trim() || '';

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="locksmith-dashboard">
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 + tabInset }} showsVerticalScrollIndicator={false}>
                <View style={{ marginTop: 18 }}>
                    <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t(greetingKey())}</Text>
                    </View>
                </View>

                <Text className={`text-gray-900 font-outfit-bold ${company ? 'mb-1.5' : 'mb-3'}`} style={TYPE.screenTitle}>
                    {t('locksmithDashboard.ready')}{firstName ? `, ${firstName}` : ''}
                </Text>
                {company ? (
                    <View className="flex-row items-center mb-6" style={{ gap: 8 }} testID="locksmith-dashboard-company">
                        <Building2 size={18} color="#1E56E3" />
                        <Text className="font-outfit-semibold flex-1" numberOfLines={1} style={{ fontSize: 17, lineHeight: 24, color: '#4A5470' }}>{company}</Text>
                    </View>
                ) : null}

                {/* What is left of the setup, as a bar of steps: the first thing to see until it is all done. */}
                {progress && !progress.complete ? (
                    <View className="mb-6 p-4" style={CARD} testID="locksmith-dashboard-progress">
                        <View className="flex-row items-center justify-between">
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: SC.text }}>{t('locksmithDashboard.progress.title')}</Text>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: SC.muted }}>{t('locksmithDashboard.progress.steps', { done: progress.done, total: progress.total })}</Text>
                        </View>
                        <View className="flex-row" style={{ gap: 6, marginTop: 12 }}>
                            {Array.from({ length: progress.total }, (_, i) => (
                                <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < progress.done ? '#1E56E3' : '#E4EAF5' }} />
                            ))}
                        </View>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 10 }}>{t('locksmithDashboard.progress.sub')}</Text>
                        <TouchableOpacity onPress={() => router.push('/locksmith-onboarding' as never)} activeOpacity={0.8} accessibilityRole="button" style={{ marginTop: 14 }} testID="locksmith-dashboard-progress-cta">
                            <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                                <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('locksmithDashboard.progress.cta')}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {/* The operation (the feed, quoting, availability) is not built yet: say so, not an empty list that looks broken. */}
                <View className="mb-6">
                    <SectionTitle title={t('locksmithDashboard.requests.title')} />
                    <EmptyRequestsCard testID="locksmith-dashboard-empty" title={t('locksmithDashboard.requests.empty')} body={t('locksmithDashboard.requests.emptySub')} />
                </View>
            </ScrollView>
        </View>
    );
}

/** The home of an account running as a locksmith provider: its welcome with the business, what is left of the setup, and the requests (still to come). */
export function LocksmithDashboardView() {
    return (
        <ProviderVerticalProvider vertical="locksmith">
            <Dashboard />
        </ProviderVerticalProvider>
    );
}
