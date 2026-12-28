import { EmptyStateIcon } from '@/components/ui/EmptyStateIcon';
import { TYPE } from '@/lib/ui/type';
import { Gauge, Hash, ScanBarcode, Settings2, type LucideIcon } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

const CARD = { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E4EAF5' };

/** What a provider needs to have at hand before adding a truck: each tip with its own color, like the tips of the tow dashboard. */
const TIPS: { key: 'vin' | 'mechanisms' | 'capacities' | 'plate'; icon: LucideIcon; tint: string; color: string }[] = [
    { key: 'vin', icon: ScanBarcode, tint: '#E9F1FF', color: '#1E56E3' },
    { key: 'mechanisms', icon: Settings2, tint: '#EFE9FF', color: '#6D3FD6' },
    { key: 'capacities', icon: Gauge, tint: '#FFF1DC', color: '#C2620A' },
    { key: 'plate', icon: Hash, tint: '#E3F6EC', color: '#15803D' },
];

/** My trucks with no truck yet: the rounded icon, what the screen is for, and what to have at hand so the first one goes in at once. */
export function TrucksEmptyState() {
    const { t } = useTranslation();
    return (
        <View testID="trucks-empty">
            <View className="items-center" style={{ ...CARD, paddingTop: 28, paddingBottom: 26, paddingHorizontal: 22 }}>
                <EmptyStateIcon icon={TowTruckIcon} />
                <Text className="font-outfit-bold text-center" style={{ fontSize: 22, lineHeight: 28, color: '#0B1530', marginTop: 20 }}>{t('trucks.empty.title')}</Text>
                <Text className="font-outfit-regular text-center" style={{ ...TYPE.helper, fontSize: 15, lineHeight: 22, color: '#4A5470', marginTop: 8, maxWidth: 320 }}>{t('trucks.empty.body')}</Text>
            </View>

            <Text className="font-outfit-bold" style={{ fontSize: 18, color: '#0B1530', marginTop: 24, marginBottom: 12 }}>{t('trucks.empty.tipsTitle')}</Text>
            <View style={{ ...CARD, overflow: 'hidden' }} testID="trucks-empty-tips">
                {TIPS.map(({ key, icon: Icon, tint, color }, i) => (
                    <View key={key} className={`flex-row items-start px-5 py-4 ${i === TIPS.length - 1 ? '' : 'border-b border-gray-100'}`} style={{ gap: 14 }} testID={`trucks-tip-${key}`}>
                        <View className="w-11 h-11 rounded-xl justify-center items-center" style={{ backgroundColor: tint }}>
                            <Icon size={22} color={color} />
                        </View>
                        <View className="flex-1" style={{ minWidth: 0 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: '#0B1530' }}>{t(`trucks.empty.tips.${key}.title`)}</Text>
                            <Text className="font-outfit-regular" style={{ fontSize: 15, lineHeight: 22, color: '#4A5470', marginTop: 4 }}>{t(`trucks.empty.tips.${key}.body`)}</Text>
                        </View>
                    </View>
                ))}
            </View>
        </View>
    );
}
