import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { TYPE } from '@/lib/ui/type';

/** The search field with, beside it, the button of the filters (a red count when some are on): the same pair as the Requests list. */
export function JobsSearchRow({ value, onChange, active, onOpenFilters }: { value: string; onChange: (v: string) => void; active: number; onOpenFilters: () => void }) {
    const { t } = useTranslation();
    return (
        <View className="flex-row items-center" style={{ gap: 10 }}>
            <View className="flex-1 flex-row items-center bg-white rounded-2xl px-4 border border-gray-200" style={{ height: 52 }}>
                <Search size={20} color="#9CA3AF" />
                <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder={t('jobs.searchPh')}
                    placeholderTextColor="#9CA3AF"
                    returnKeyType="search"
                    autoCorrect={false}
                    className="flex-1 ml-3 font-outfit-regular"
                    style={{ ...TYPE.body, letterSpacing: 0, textAlign: 'left' }}
                    testID="jobs-search"
                />
                {value ? (
                    <TouchableOpacity onPress={() => onChange('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('jobs.searchClear')} testID="jobs-search-clear">
                        <X size={18} color="#9CA3AF" />
                    </TouchableOpacity>
                ) : null}
            </View>
            <TouchableOpacity
                onPress={onOpenFilters}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('jobs.filters.title')}
                className="items-center justify-center"
                style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: active > 0 ? '#1E56E3' : '#EAF1FF' }}
                testID="jobs-filters"
            >
                <SlidersHorizontal size={22} color={active > 0 ? '#FFFFFF' : '#1E56E3'} />
                {active > 0 ? (
                    <View className="items-center justify-center" style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#CF6B6B', borderWidth: 2, borderColor: '#F6F8FC' }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 15, color: '#FFFFFF' }}>{active}</Text>
                    </View>
                ) : null}
            </TouchableOpacity>
        </View>
    );
}
