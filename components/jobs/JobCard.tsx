import { CalendarClock, Check, ChevronRight, Clock, DollarSign, MapPin, RotateCcw, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TouchableOpacity, View } from 'react-native';

import { applicationAccepted, applicationDeclined, datesText, daysLeft, employerLabel, payText, placeText, whenText, type JobOpening } from '@/lib/jobs';
import { TYPE } from '@/lib/ui/type';

export const JC = { blue: '#1E56E3', soft: '#EAF1FF', text: '#0B1530', muted: '#6B7490', border: '#E4EAF5', green: '#047857', greenSoft: '#E7F8F1' };

/** The detail's kind of business, as the app's section badge (pill with a dot) above the title; how it is paid has its own card below. */
export function JobBadges({ job }: { job: JobOpening }) {
    const { t } = useTranslation();
    return (
        <View testID="job-type-eyebrow" className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
            <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
            <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t(`jobs.type.${job.employerType}`).toUpperCase()}</Text>
        </View>
    );
}

/**
 * One opening in the list, in four tiers so it reads top to bottom: the kind of business (small capitals) with "Applied" and the
 * dismiss cross on the right; who and what role; the pay; and, as plain lines with an icon, how it is paid, when and where.
 */
export function JobCard({ job, onPress, dismissed = false, onDismiss }: { job: JobOpening; onPress: () => void; /** It is in the "Dismissed" list: the cross becomes "Restore". */ dismissed?: boolean; /** Crosses it out of the list (or, when `dismissed`, brings it back). */ onDismiss?: () => void }) {
    const { t, i18n } = useTranslation();
    const place = placeText(job);
    const left = daysLeft(job.applyBy);
    const closing = left !== null && left >= 0 && left <= 2;
    return (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.85}
            accessibilityRole="button"
            testID={`job-card-${job.id}`}
            style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: JC.border, padding: 16, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 }}
        >
            <View className="flex-row items-center justify-between" style={{ minHeight: 24 }}>
                <View testID="job-card-type" className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                    <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t(`jobs.type.${job.employerType}`).toUpperCase()}</Text>
                </View>
                <View className="flex-row items-center" style={{ gap: 8 }}>
                {applicationDeclined(job) ? (
                    <View testID="job-card-declined" className="flex-row items-center" style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: '#E6EAF2' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#4A5470' }}>{t('jobs.declined.badge')}</Text>
                    </View>
                ) : applicationAccepted(job) ? (
                    <View testID="job-card-accepted" className="flex-row items-center" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: JC.green }}>
                        <Check size={13} color="#FFFFFF" strokeWidth={3} />
                        <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#FFFFFF' }}>{t('jobs.accepted.badge')}</Text>
                    </View>
                ) : job.applied ? (
                    <View testID="job-card-applied" className="flex-row items-center" style={{ gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: JC.greenSoft }}>
                        <Check size={13} color={JC.green} strokeWidth={3} />
                        <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: JC.green }}>{t('jobs.applied')}</Text>
                    </View>
                ) : null}
                {onDismiss ? (
                    <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(dismissed ? 'jobs.restore' : 'jobs.dismiss')} testID={dismissed ? 'job-card-restore' : 'job-card-dismiss'}
                        style={({ pressed }) => ({ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#D7DEEC' : '#F0F3FA' })}>
                        {dismissed ? <RotateCcw size={16} color={JC.muted} /> : <X size={16} color={JC.muted} />}
                    </Pressable>
                ) : null}
                </View>
            </View>
            <View className="flex-row items-center" style={{ marginTop: 4, gap: 8 }}>
                <View style={{ flex: 1 }}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }} numberOfLines={2}>{employerLabel(job, t)}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.body, color: JC.muted, marginTop: 2 }} numberOfLines={2}>{job.title}</Text>
                </View>
                <ChevronRight size={20} color={JC.muted} />
            </View>
            <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F0F3FA' }}>
                <Text className="font-outfit-bold" style={{ fontSize: 22, lineHeight: 28, color: JC.blue }}>{payText(job, t)}</Text>
            </View>
            <View style={{ gap: 4, marginTop: 10 }}>
                {/* How it is paid is one more line of the list, above the dates: no badge, so it never sits next to the kind of business. */}
                <View testID="job-card-unit" className="flex-row items-center" style={{ gap: 6 }}>
                    <DollarSign size={15} color={JC.muted} />
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted, flexShrink: 1 }}>{t(`jobs.filters.by_${job.payUnit}`)}</Text>
                </View>
                <View className="flex-row items-center" style={{ gap: 6 }}>
                    <Clock size={15} color={JC.muted} />
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted, flexShrink: 1 }}>{whenText(job, i18n.language, t('jobs.when.everyDay'))}</Text>
                </View>
                {place ? (
                    <View className="flex-row items-center" style={{ gap: 6 }}>
                        <MapPin size={15} color={JC.muted} />
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted, flexShrink: 1 }}>{place}</Text>
                    </View>
                ) : null}
                {left !== null && left >= 0 && !job.applied ? (
                    <View testID="job-card-apply-by" className="flex-row items-center" style={{ gap: 6 }}>
                        <CalendarClock size={15} color={closing ? '#B45309' : JC.muted} />
                        <Text className={closing ? 'font-outfit-bold' : 'font-outfit-regular'} style={{ ...TYPE.helper, color: closing ? '#B45309' : JC.muted, flexShrink: 1 }}>
                            {left === 0 ? t('jobs.detail.lastDay') : t('jobs.card.applyBy', { date: datesText({ startsOn: job.applyBy, endsOn: null }, i18n.language) })}
                        </Text>
                    </View>
                ) : null}
            </View>
        </TouchableOpacity>
    );
}
