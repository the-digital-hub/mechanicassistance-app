import { BriefcaseBusiness, ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { employerLabel, payText, placeText, type JobOpening } from '@/lib/jobs';
import { TYPE } from '@/lib/ui/type';

const C = { blue: '#1E56E3', soft: '#EAF1FF', text: '#0B1530', muted: '#6B7490', border: '#EEF2FA' };

/** How many openings the dashboard card lists. */
export const DASHBOARD_JOBS = 3;

/**
 * The technician's dashboard: openings near them, only for those who turned the alerts on. Nothing is drawn without openings.
 * A row opens that opening; "See all" opens the board.
 */
export function JobOpeningsCard({ items, onOpen, onSeeAll }: { items: JobOpening[]; onOpen: (job: JobOpening) => void; onSeeAll: () => void }) {
    const { t } = useTranslation();
    const shown = items.filter((o) => !o.applied).slice(0, DASHBOARD_JOBS);
    if (shown.length === 0) return null;
    return (
        <View testID="dashboard-jobs" style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 16, gap: 4, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 }}>
            <View className="flex-row items-center" style={{ gap: 10 }}>
                <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.soft }}>
                    <BriefcaseBusiness size={18} color={C.blue} />
                </View>
                <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: C.text, flex: 1 }}>{t('jobs.dashboard.title')}</Text>
                <TouchableOpacity onPress={onSeeAll} accessibilityRole="button" testID="dashboard-jobs-all">
                    <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: C.blue }}>{t('jobs.dashboard.seeAll')}</Text>
                </TouchableOpacity>
            </View>
            {shown.map((job, i) => {
                const place = placeText(job);
                return (
                    <TouchableOpacity
                        key={job.id}
                        onPress={() => onOpen(job)}
                        activeOpacity={0.8}
                        testID={`dashboard-job-${job.id}`}
                        className="flex-row items-center"
                        style={{ gap: 8, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.border, marginTop: i === 0 ? 8 : 0 }}
                    >
                        <View style={{ flex: 1 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.option, color: C.text }} numberOfLines={1}>{employerLabel(job, t)}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: C.muted }} numberOfLines={1}>
                                {[payText(job, t), place].filter(Boolean).join(' · ')}
                            </Text>
                        </View>
                        <ChevronRight size={18} color={C.muted} />
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}
