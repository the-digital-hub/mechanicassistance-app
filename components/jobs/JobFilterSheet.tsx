import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { SheetHandle } from '@/components/ui/SheetHandle';
import { SlideModal } from '@/components/ui/SlideModal';
import { NO_JOB_FILTERS, type JobEmployerType, type JobFilters, type JobPayUnit } from '@/lib/jobs';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { TYPE } from '@/lib/ui/type';

const C = { blue: '#1E56E3', text: '#0B1530', muted: '#6B7490' };

function Group<V extends string | number>({ label, value, options, onChange, testID }: { label: string; value: V | null; options: { value: V | null; label: string }[]; onChange: (v: V | null) => void; testID: string }) {
    return (
        <View style={{ gap: 10 }}>
            <Text className="font-outfit-bold" style={{ ...TYPE.eyebrow, color: C.muted }}>{label.toUpperCase()}</Text>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                {options.map((o) => {
                    const on = o.value === value;
                    return (
                        <TouchableOpacity
                            key={String(o.value)}
                            onPress={() => onChange(o.value)}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            testID={`${testID}-${o.value ?? 'all'}`}
                            style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 100, justifyContent: 'center', backgroundColor: on ? C.blue : '#FFFFFF', borderWidth: 1, borderColor: on ? C.blue : '#E2E8F0' }}
                        >
                            <Text className="font-outfit-medium" style={{ ...TYPE.body, color: on ? '#FFFFFF' : '#374151' }}>{o.label}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );
}

/** Business, how it is paid and how far: chosen in the sheet, applied with "Show results". */
export function JobFilterSheet({ visible, filters, onClose, onApply }: { visible: boolean; filters: JobFilters; onClose: () => void; onApply: (f: JobFilters) => void }) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState<JobFilters>(filters);
    useEffect(() => { if (visible) setDraft(filters); }, [visible, filters]);
    const all = t('jobs.filters.all');
    const types: JobEmployerType[] = ['dealership', 'repair_shop', 'body_shop', 'other'];
    const units: JobPayUnit[] = ['hour', 'day'];

    return (
        <SlideModal visible={visible} onClose={onClose}>
            <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 20 }} testID="jobs-filter-sheet">
                <View>
                    <SheetHandle />
                    <Text className="font-outfit-bold" style={{ ...TYPE.section, color: C.text }}>{t('jobs.filters.title')}</Text>
                </View>
                <Group<JobEmployerType> testID="jobs-f-type" label={t('jobs.filters.business')} value={draft.type} onChange={(type) => setDraft((d) => ({ ...d, type }))}
                    options={[{ value: null, label: all }, ...types.map((v) => ({ value: v, label: t(`jobs.type.${v}`) }))]} />
                <Group<JobPayUnit> testID="jobs-f-unit" label={t('jobs.filters.paid')} value={draft.unit} onChange={(unit) => setDraft((d) => ({ ...d, unit }))}
                    options={[{ value: null, label: all }, ...units.map((v) => ({ value: v, label: t(`jobs.filters.by_${v}`) }))]} />
                <Group<number> testID="jobs-f-miles" label={t('jobs.filters.within')} value={draft.maxMiles} onChange={(maxMiles) => setDraft((d) => ({ ...d, maxMiles }))}
                    options={[{ value: null, label: t('jobs.filters.anyDistance') }, ...[10, 25, 50].map((v) => ({ value: v, label: t('jobs.filters.miles', { count: v }) }))]} />
                <View style={{ gap: 10 }}>
                    <TouchableOpacity onPress={() => onApply(draft)} activeOpacity={0.85} testID="jobs-filters-apply" style={{ minHeight: 52, borderRadius: BUTTON_RADIUS, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#FFFFFF' }}>{t('jobs.filters.show')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setDraft(NO_JOB_FILTERS)} activeOpacity={0.85} testID="jobs-filters-clear" style={{ minHeight: 52, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#4A5470' }}>{t('jobs.filters.clear')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </SlideModal>
    );
}
