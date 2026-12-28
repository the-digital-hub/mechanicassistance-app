import { LinearGradient } from 'expo-linear-gradient';
import { X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { SlideModal } from '@/components/ui/SlideModal';
import { SHEET } from '@/lib/ui/sheet';
import { TYPE } from '@/lib/ui/type';

const C = { blue: '#1E56E3', soft: '#EAF1FF', text: '#0B1530' };

export type StoresView = 'list' | 'map';
export type StoresSort = 'openFirst' | 'closest';
export interface StoresFilter { view: StoresView; sort: StoresSort; onlyOpen: boolean }
export const DEFAULT_STORES_FILTER: StoresFilter = { view: 'list', sort: 'openFirst', onlyOpen: false };

/** How many of the options differ from the defaults (the view does not count: it is not a filter). */
export function storesFilterCount(f: StoresFilter): number {
    return (f.sort !== DEFAULT_STORES_FILTER.sort ? 1 : 0) + (f.onlyOpen ? 1 : 0);
}

function Pill({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="radio" accessibilityState={{ selected: on }} className="flex-row items-center" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 100, backgroundColor: on ? C.blue : C.soft }} testID={testID}>
            <Text className="font-outfit-bold" style={{ fontSize: 14, color: on ? '#FFFFFF' : C.blue }}>{label}</Text>
        </TouchableOpacity>
    );
}

/**
 * How the parts stores are shown, in the sheet from below the app uses for its filters: as a list or on the map, the closest first or the
 * open ones first, and whether to hide the closed ones. Applied together with "Apply", reset with "Clear".
 */
export function StoresFilterSheet({ visible, onClose, value, onApply }: { visible: boolean; onClose: () => void; value: StoresFilter; onApply: (f: StoresFilter) => void }) {
    const { t } = useTranslation();
    const k = 'appointments.onSite.buyParts.filter';
    const [draft, setDraft] = React.useState(value);
    React.useEffect(() => {
        if (visible) setDraft(value);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);
    const heading = { ...TYPE.question, color: C.text, marginTop: 18, marginBottom: 10 } as const;

    return (
        <SlideModal visible={visible} onClose={onClose}>
            <View style={{ ...SHEET, paddingTop: 16 }} testID="stores-filter-sheet">
                <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 20 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 22, letterSpacing: -0.4, color: C.text }}>{t(`${k}.title`)}</Text>
                    <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('a11y.close')} className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#EEF1F6' }}>
                        <X size={16} color="#4B5563" />
                    </TouchableOpacity>
                </View>
                <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
                    <Text className="font-outfit-bold" style={heading}>{t(`${k}.viewTitle`)}</Text>
                    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                        <Pill label={t(`${k}.list`)} on={draft.view === 'list'} onPress={() => setDraft({ ...draft, view: 'list' })} testID="stores-view-list" />
                        <Pill label={t(`${k}.map`)} on={draft.view === 'map'} onPress={() => setDraft({ ...draft, view: 'map' })} testID="stores-view-map" />
                    </View>
                    <Text className="font-outfit-bold" style={heading}>{t(`${k}.sortTitle`)}</Text>
                    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                        <Pill label={t(`${k}.openFirst`)} on={draft.sort === 'openFirst'} onPress={() => setDraft({ ...draft, sort: 'openFirst' })} testID="stores-sort-open" />
                        <Pill label={t(`${k}.closest`)} on={draft.sort === 'closest'} onPress={() => setDraft({ ...draft, sort: 'closest' })} testID="stores-sort-closest" />
                    </View>
                    <Text className="font-outfit-bold" style={heading}>{t(`${k}.showTitle`)}</Text>
                    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                        <Pill label={t(`${k}.all`)} on={!draft.onlyOpen} onPress={() => setDraft({ ...draft, onlyOpen: false })} testID="stores-show-all" />
                        <Pill label={t(`${k}.onlyOpen`)} on={draft.onlyOpen} onPress={() => setDraft({ ...draft, onlyOpen: true })} testID="stores-show-open" />
                    </View>
                </View>

                {/* Stacked: the action on top, the way out under it. */}
                <View style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 30, gap: 8 }}>
                    <TouchableOpacity onPress={() => onApply(draft)} activeOpacity={0.85} accessibilityRole="button" testID="stores-filter-apply">
                        <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
                            <Text className="font-outfit-bold text-white" style={TYPE.button}>{t('appointments.filters.apply')}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setDraft(DEFAULT_STORES_FILTER)} activeOpacity={0.85} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 56, borderRadius: 14, backgroundColor: '#E6EAF2' }} testID="stores-filter-clear">
                        <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('appointments.filters.clear')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </SlideModal>
    );
}
