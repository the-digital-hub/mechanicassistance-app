import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import type { JobFilters } from '@/lib/jobs';
import { TYPE } from '@/lib/ui/type';

import { JC } from './JobCard';

/**
 * Under the search row: how many openings match as a badge, and one chip per filter in force (tap one to drop it), so the technician
 * sees why the list is short without opening the sheet.
 */
export function JobResultsBar({ count, filtering, filters, onChange }: { count: number; filtering: boolean; filters: JobFilters; onChange: (next: JobFilters) => void }) {
    const { t } = useTranslation();
    const chips: { key: string; label: string; clear: Partial<JobFilters> }[] = [];
    if (filters.applied) chips.push({ key: 'applied', label: t(filters.applied === 'yes' ? 'jobs.filters.appliedTo' : 'jobs.filters.notApplied'), clear: { applied: null } });
    if (filters.dismissed) chips.push({ key: 'dismissed', label: t('jobs.filters.dismissed'), clear: { dismissed: null } });
    if (filters.type) chips.push({ key: 'type', label: t(`jobs.type.${filters.type}`), clear: { type: null } });
    if (filters.unit) chips.push({ key: 'unit', label: t(`jobs.filters.by_${filters.unit}`), clear: { unit: null } });
    if (filters.maxMiles !== null) chips.push({ key: 'miles', label: t('jobs.filters.miles', { count: filters.maxMiles }), clear: { maxMiles: null } });
    if (filters.when) chips.push({ key: 'when', label: t(`jobs.filters.when_${filters.when}`), clear: { when: null } });
    if (filters.specialty) chips.push({ key: 'specialty', label: filters.specialty, clear: { specialty: null } });
    if (filters.maxExperience !== null) chips.push({ key: 'exp', label: filters.maxExperience === 0 ? t('jobs.filters.noExperience') : t('jobs.filters.upToYears', { count: filters.maxExperience }), clear: { maxExperience: null } });
    if (filters.certs) chips.push({ key: 'certs', label: t('jobs.filters.noCerts'), clear: { certs: null } });

    return (
        <View testID="jobs-results-bar" className="flex-row flex-wrap items-center" style={{ gap: 8 }}>
            <View className="flex-row items-center" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, backgroundColor: JC.soft }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: JC.blue }} />
                <Text testID="jobs-count" className="font-outfit-semibold" style={{ ...TYPE.helper, color: JC.blue }}>{t(filtering ? 'jobs.resultsFiltered' : 'jobs.results', { count })}</Text>
            </View>
            {chips.map((c) => (
                <TouchableOpacity key={c.key} onPress={() => onChange({ ...filters, ...c.clear })} activeOpacity={0.8} accessibilityRole="button" testID={`jobs-chip-${c.key}`}
                    className="flex-row items-center" style={{ gap: 6, paddingLeft: 12, paddingRight: 8, paddingVertical: 6, borderRadius: 100, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D7E4FF' }}>
                    <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.text }}>{c.label}</Text>
                    <X size={14} color={JC.muted} />
                </TouchableOpacity>
            ))}
        </View>
    );
}
