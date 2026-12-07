import { CalendarClock } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import type { MaintenanceState, MaintenanceStep } from '@/lib/vault/maintenance';

const INK = { text: '#0B1530', muted: '#6B7490', mutedLight: '#8C96AE', blue: '#1E56E3', border: '#EEF2FA', line: '#D5DEF0' };
const TONES: Record<MaintenanceState, { dot: string; bg: string; fg: string }> = {
    overdue: { dot: '#E53E3E', bg: '#FDECEC', fg: '#B42318' },
    soon: { dot: '#F59E0B', bg: '#FFF4E0', fg: '#8A5200' },
    later: { dot: INK.blue, bg: '#EAF1FF', fg: INK.blue },
};
/** The timeline shows this many at first; the rest open with "Show all". */
const FIRST = 4;
/** Where the dot sits in a row, and its size: the line runs through its centre. */
const DOT = 16;
const DOT_TOP = 4;
const RAIL = 28;

/**
 * The vehicle's maintenance as a vertical timeline: "Now" with the mileage at the top, then what comes next, the closest first, each with
 * when it is due, how far that is, and when it was last done. Typical intervals, not the manufacturer's schedule: a line says so.
 */
export function MaintenanceTimeline({ steps, mileage, onSchedule }: { steps: MaintenanceStep[]; mileage: number | null; onSchedule: () => void }) {
    const { t, i18n } = useTranslation();
    const [all, setAll] = useState(false);
    const shown = all ? steps : steps.slice(0, FIRST);
    const num = (n: number) => n.toLocaleString('en-US');
    const day = (iso: string) => {
        const d = new Date(iso);
        return isNaN(d.getTime()) ? '' : d.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' });
    };

    return (
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: INK.border, padding: 16, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 }} testID="maintenance-timeline">
            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: INK.muted, marginBottom: 14 }}>{t('vault.maintenance.hint')}</Text>

            {/* Where the vehicle is now: the first point of the line. */}
            <Row first last={shown.length === 0} dot={INK.blue} filled>
                <View className="flex-row items-center" style={{ gap: 8, minHeight: DOT + DOT_TOP * 2 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 22, color: INK.text }}>{t('vault.maintenance.now')}</Text>
                    {mileage !== null ? (
                        <View style={{ paddingHorizontal: 10, paddingVertical: 2, borderRadius: 100, backgroundColor: '#EAF1FF' }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: INK.blue }}>{t('vault.miles', { miles: num(mileage) })}</Text>
                        </View>
                    ) : null}
                </View>
            </Row>

            {shown.map((s, i) => {
                const tone = TONES[s.state];
                // On the mark exactly: the badge says so too ("Coming up" next to "Due now" contradicted itself).
                const dueNow = s.dueMiles !== null && s.milesLeft === 0;
                const byMiles = s.dueMiles !== null;
                // The figure that says how far: miles when the job is by distance, days when it is only by time.
                const away = byMiles && s.milesLeft !== null
                    ? s.milesLeft < 0 ? t('vault.maintenance.pastMiles', { miles: num(-s.milesLeft) }) : s.milesLeft === 0 ? null : t('vault.maintenance.leftMiles', { miles: num(s.milesLeft) })
                    : s.daysLeft !== null
                        ? s.daysLeft < 0 ? t('vault.maintenance.pastDays', { count: -s.daysLeft }) : t('vault.maintenance.leftDays', { count: s.daysLeft })
                        : null;
                const when = byMiles ? t(s.estimated ? 'vault.maintenance.aroundMiles' : 'vault.maintenance.atMiles', { miles: num(s.dueMiles as number) }) : s.dueAt ? t('vault.maintenance.byDate', { date: day(s.dueAt) }) : '';
                const lastParts = [s.lastMiles !== null ? t('vault.miles', { miles: num(s.lastMiles) }) : null, s.lastAt ? day(s.lastAt) : null].filter(Boolean).join(' · ');
                const last = s.lastAt || s.lastMiles !== null
                    ? t('vault.maintenance.last', { when: lastParts })
                    : s.everyMiles ? t('vault.maintenance.noRecord', { miles: num(s.everyMiles) }) : t('vault.maintenance.noRecordTime');
                return (
                    <Row key={s.kind} last={i === shown.length - 1} dot={tone.dot}>
                        <View className="flex-row items-start justify-between" style={{ gap: 8 }}>
                            <Text className="font-outfit-bold flex-1" style={{ fontSize: 16, lineHeight: 22, color: INK.text }}>{t(`vault.maintenance.kind.${s.kind}`)}</Text>
                            <View style={{ paddingHorizontal: 10, paddingVertical: 2, borderRadius: 100, backgroundColor: tone.bg }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: tone.fg }}>{dueNow ? t('vault.maintenance.dueNow') : t(`vault.maintenance.state.${s.state}`)}</Text>
                            </View>
                        </View>
                        <Text className="font-outfit-semibold" style={{ fontSize: 14, lineHeight: 20, color: INK.text, marginTop: 2 }}>
                            {when}
                            {away ? <Text style={{ color: tone.fg }}>{when ? ` · ${away}` : away}</Text> : null}
                        </Text>
                        <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: INK.mutedLight, marginTop: 2 }}>{last}</Text>
                    </Row>
                );
            })}

            {steps.length > FIRST ? (
                <TouchableOpacity onPress={() => setAll((v) => !v)} activeOpacity={0.7} accessibilityRole="button" className="self-start" style={{ marginLeft: RAIL + 8, marginTop: -4, marginBottom: 6, paddingVertical: 6 }} testID="maintenance-toggle">
                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: INK.blue }}>{all ? t('vault.maintenance.showLess') : t('vault.maintenance.showAll', { count: steps.length - FIRST })}</Text>
                </TouchableOpacity>
            ) : null}

            <TouchableOpacity onPress={onSchedule} activeOpacity={0.8} accessibilityRole="button" className="flex-row items-center justify-center" style={{ gap: 8, minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: INK.blue, marginTop: 8 }} testID="maintenance-schedule">
                <CalendarClock size={18} color="#FFFFFF" />
                <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#FFFFFF' }}>{t('vault.maintenance.schedule')}</Text>
            </TouchableOpacity>
        </View>
    );
}

/** One stop of the timeline: the rail with its dot on the left (the line runs through all of them), the content on the right. */
function Row({ children, dot, first, last, filled }: { children: React.ReactNode; dot: string; first?: boolean; last?: boolean; filled?: boolean }) {
    return (
        <View className="flex-row" style={{ minHeight: 36 }}>
            <View style={{ width: RAIL, alignItems: 'center' }}>
                {/* The line: from the dot of the previous one to the dot of the next. */}
                <View style={{ position: 'absolute', left: RAIL / 2 - 1, width: 2, top: first ? DOT_TOP + DOT / 2 : 0, bottom: last ? undefined : 0, height: last ? DOT_TOP + DOT / 2 : undefined, backgroundColor: INK.line }} />
                <View style={{ marginTop: DOT_TOP, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: dot, borderWidth: filled ? 4 : 3, borderColor: filled ? '#BFD3F5' : '#FFFFFF' }} />
            </View>
            <View className="flex-1" style={{ paddingLeft: 8, paddingBottom: last ? 4 : 18 }}>{children}</View>
        </View>
    );
}
