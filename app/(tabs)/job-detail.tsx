import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Award, CalendarClock, CalendarDays, Check, Clock, DollarSign, History, Info, Lock, Mail, MapPin, Phone, Users, Wrench, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, AppState, Image, Linking, ScrollView, Text, TextInput, TouchableOpacity, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { JobBadges, JC } from '@/components/jobs/JobCard';
import { JobDisclaimer } from '@/components/jobs/JobDisclaimer';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { Stars } from '@/components/offer/OfferSections';
import { FixedLocationMap } from '@/components/ui/FixedLocationMap';
import { SlideModal } from '@/components/ui/SlideModal';
import { useUser } from '@/context/UserContext';
import { appointmentDAO } from '@/lib/dao/AppointmentDAO';
import { jobOpeningDAO } from '@/lib/dao/JobOpeningDAO';
import type { MechanicStats } from '@/lib/dao/interfaces';
import { ApiError } from '@/lib/api/types';
import { WITHDRAW_LIVE, applicationAccepted, applicationAnswered, applicationDeclined, datesText, daysLeft, daysText, employerLabel, hoursText, payText, relativeDay, shiftHours, type JobOpening } from '@/lib/jobs';
import { formatMoney } from '@/lib/payments/paymentSource';
import { BUTTON_RADIUS, CONFIRM_CTA, CONFIRM_GRADIENT, FLOATING_CTA, FLOATING_FOOTER } from '@/lib/ui/floatingFooter';
import { TYPE } from '@/lib/ui/type';

const CARD: ViewStyle = { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: JC.border, padding: 16, gap: 16 };

/** A fact with a large icon: what it is (small capitals), its value, and a line under it when it needs one. */
function InfoRow({ icon: Icon, image, label, value, sub, badge, testID, children }: { icon?: LucideIcon; image?: number; label: string; value: string; sub?: string; badge?: string; testID?: string; children?: ReactNode }) {
    return (
        <View className="flex-row items-center" style={{ gap: 14 }} testID={testID}>
            <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: JC.soft }}>
                {image ? <Image source={image} style={{ width: 32, height: 32 }} resizeMode="contain" /> : Icon ? <Icon size={26} color={JC.blue} /> : null}
            </View>
            <View style={{ flex: 1 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.eyebrow, color: JC.muted }}>{label.toUpperCase()}</Text>
                <View className="flex-row items-center flex-wrap" style={{ gap: 8 }}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{value}</Text>
                    {badge ? (
                        <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100, backgroundColor: '#FFF1DB' }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#B45309' }}>{badge}</Text>
                        </View>
                    ) : null}
                </View>
                {sub ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted }}>{sub}</Text> : null}
                {children}
            </View>
        </View>
    );
}

/** One opening: how it is paid, when it is needed, where, what is asked, and "Apply" (the data shared is shown before sending). */
export default function JobDetailScreen() {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const { id } = useLocalSearchParams<{ id: string }>();
    const { user } = useUser();
    const [job, setJob] = useState<JobOpening | null | undefined>(undefined);
    const [sheet, setSheet] = useState(false);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    // The platform's reviews go with the application: they are shown, summed up, before sending.
    const [stats, setStats] = useState<MechanicStats | null>(null);
    const { height } = useWindowDimensions();

    useEffect(() => {
        let alive = true;
        jobOpeningDAO.get(String(id)).then((j) => { if (alive) setJob(j); }).catch(() => { if (alive) setJob(null); });
        return () => { alive = false; };
    }, [id]);

    // The business answers (or passes) while this screen sits open: ask again when the technician comes back to it or to the app,
    // so what is shown is what the business decided. A failed refresh keeps what is on screen.
    const refresh = useCallback(() => {
        jobOpeningDAO.get(String(id)).then((j) => { if (j) setJob(j); }).catch(() => undefined);
    }, [id]);
    useFocusEffect(refresh);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
        return () => sub.remove();
    }, [refresh]);

    useEffect(() => {
        if (!sheet || stats) return;
        appointmentDAO.getMyStats().then(setStats).catch(() => undefined);
    }, [sheet, stats]);

    const send = async () => {
        if (!job || sending) return;
        setSending(true);
        setProblem(null);
        try {
            await jobOpeningDAO.apply(job.id, { message: message.trim() || undefined });
            setSheet(false);
            // Now the business shows its name: ask for the opening again.
            setJob((await jobOpeningDAO.get(job.id).catch(() => null)) ?? { ...job, applied: true });
        } catch (e) {
            // 409: already applied (from another phone): it is the same as done.
            if (e instanceof ApiError && e.statusCode === 409) {
                setJob({ ...job, applied: true });
                setSheet(false);
            } else {
                setProblem(t('jobs.apply.failed'));
            }
        } finally {
            setSending(false);
        }
    };

    // Only while the business has not answered: its name is kept back until then (MA-706).
    const withdraw = () => {
        if (!job || withdrawing) return;
        Alert.alert(t('jobs.withdraw.confirmTitle'), t('jobs.withdraw.confirmBody'), [
            { text: t('jobs.withdraw.keep'), style: 'cancel' },
            {
                text: t('jobs.withdraw.confirm'),
                style: 'destructive',
                onPress: async () => {
                    setWithdrawing(true);
                    try {
                        await jobOpeningDAO.withdraw(job.id);
                        setJob((await jobOpeningDAO.get(job.id).catch(() => null)) ?? { ...job, applied: false });
                    } catch {
                        Alert.alert(t('jobs.withdraw.failed'));
                    } finally {
                        setWithdrawing(false);
                    }
                },
            },
        ]);
    };

    if (job === undefined) return <ActivityIndicator style={{ marginTop: 80 }} color={JC.blue} />;
    if (job === null) {
        return <Text className="font-outfit-regular" style={{ ...TYPE.body, color: JC.muted, textAlign: 'center', marginTop: 80, paddingHorizontal: 24 }}>{t('jobs.gone')}</Text>;
    }

    const hidden = !job.employerName?.trim();
    // The business answered (the push "Respondieron a tu postulación"): say so here too, not the "if it is interested" line.
    const answered = applicationAnswered(job);
    const declined = applicationDeclined(job);
    const accepted = applicationAccepted(job);
    const contact = job.workshopContact;
    // Withdrawing only while it is still unanswered: by the status when the backend sends it, else by the name still being kept back.
    const canWithdraw = WITHDRAW_LIVE && !!job.applied && (job.applicationStatus ? job.applicationStatus === 'pending' : hidden);
    const label = employerLabel(job, t);
    const byDay = job.payUnit === 'day';
    const hours = hoursText(job, lang);
    const shift = shiftHours(job);
    const days = daysText(job.days, lang, t('jobs.when.everyDay'));
    const range = !!job.endsOn && job.endsOn !== job.startsOn;
    const dateLong = datesText(job, lang, true);
    const dateShort = datesText(job, lang);
    const rel = relativeDay(job.startsOn);
    const structured = !!(days || dateLong || hours);
    // The shop's own words for the day's hours, when it did not give them as times.
    const dailyText = !hours && structured && job.schedule?.trim() ? job.schedule.trim() : '';
    const left = daysLeft(job.applyBy);
    const deadline = datesText({ startsOn: job.applyBy, endsOn: null }, lang, true);
    const certs = (job.certifications ?? []).filter(Boolean);
    const allAse = certs.length > 0 && certs.every((c) => /^ase\b/i.test(c.trim()));
    const anyAse = certs.some((c) => /^ase\b/i.test(c.trim()));
    const asks = !!(job.specialty || certs.length || job.positions || job.experienceYears || job.additionalRequirements?.trim());
    const place = [job.city, job.state].filter(Boolean).join(', ');
    const away = job.distanceMiles != null && Number.isFinite(job.distanceMiles) ? t('jobs.detail.away', { miles: Math.round(job.distanceMiles * 10) / 10 }) : undefined;
    const estimate = !byDay && shift ? t('jobs.detail.estimate', { amount: formatMoney(job.payAmount * shift).replace(/\.00$/, ''), hours: shift }) : null;
    const fullName = [user?.name, user?.surname].filter(Boolean).join(' ');
    const initials = user?.name && user?.surname ? (user.name[0] + user.surname[0]).toUpperCase() : 'U';
    const avg = stats?.avgRating != null && Number.isFinite(Number(stats.avgRating)) ? Number(stats.avgRating) : null;
    const reviewCount = stats?.ratingCount ?? 0;
    // With reviews, the numbers are already next to the avatar; the row only says something when there are none.
    const reviewsSub = reviewCount > 0 && avg !== null ? undefined : stats ? t('jobs.apply.noReviews') : undefined;
    const shared: { key: string; text: string; sub?: string }[] = [
        ...(user?.phone ? [{ key: 'phone', text: user.phone }] : []),
        ...(user?.email ? [{ key: 'email', text: user.email }] : []),
        { key: 'skills', text: t('jobs.apply.sharedProfile') },
        { key: 'reviews', text: t('jobs.apply.sharedReviews'), sub: reviewsSub },
    ];
    const footerButton: ViewStyle = { borderRadius: BUTTON_RADIUS, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' };

    return (
        <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
            <KeyboardAwareScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingBottom: 40, gap: 14 }}>
                <JobBadges job={job} />
                <View>
                    <Text className="font-outfit-bold" style={{ ...TYPE.screenTitle, color: JC.text }}>{label}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.option, color: JC.muted, marginTop: 4 }}>{job.title}</Text>
                    {hidden ? (
                        <View testID="job-hidden-note" className="flex-row items-center" style={{ gap: 6, marginTop: 8 }}>
                            <Lock size={14} color={JC.muted} />
                            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted, flexShrink: 1 }}>{t('jobs.hiddenNote')}</Text>
                        </View>
                    ) : null}
                </View>

                {/* Once applied: what happens next, without naming anyone. */}
                {declined ? (
                    <View testID="job-declined" className="flex-row" style={{ ...CARD, flexDirection: 'row', gap: 14, backgroundColor: '#F1F4F9', borderColor: '#E1E6F0' }}>
                        <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#8A93AB' }}>
                            <X size={28} color="#FFFFFF" strokeWidth={3} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: '#4A5470' }}>{t('jobs.declined.title')}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.body, color: '#4A5470' }}>{t('jobs.declined.body')}</Text>
                        </View>
                    </View>
                ) : accepted ? (
                    <View testID="job-accepted" className="flex-row" style={{ ...CARD, flexDirection: 'row', gap: 14, backgroundColor: JC.greenSoft, borderColor: '#BDEBD7' }}>
                        <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: JC.green }}>
                            <Check size={28} color="#FFFFFF" strokeWidth={3} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.green }}>{t('jobs.accepted.title')}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.body, color: '#065F46' }}>{t('jobs.accepted.body')}</Text>
                        </View>
                    </View>
                ) : job.applied ? (
                    <View testID={answered ? 'job-answered' : 'job-sent'} className="flex-row" style={{ ...CARD, flexDirection: 'row', gap: 14, backgroundColor: JC.greenSoft, borderColor: '#BDEBD7' }}>
                        <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: JC.green }}>
                            <Check size={28} color="#FFFFFF" strokeWidth={3} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.green }}>{t(answered ? 'jobs.answered.title' : 'jobs.sent.title')}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.body, color: '#065F46' }}>{t(answered ? 'jobs.answered.body' : 'jobs.sent.body')}</Text>
                        </View>
                    </View>
                ) : null}

                {/* Only for the accepted technician: the exact address and who to call (MA-712). Nobody else receives these. */}
                {accepted && (job.address || contact?.contactName || contact?.phone || contact?.email) ? (
                    <View testID="job-contact" style={{ ...CARD, gap: 14 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{t('jobs.accepted.contactTitle')}</Text>
                        {job.address ? <InfoRow icon={MapPin} label={t('jobs.accepted.address')} value={job.address} /> : null}
                        {contact?.contactName ? <InfoRow icon={Users} label={t('jobs.accepted.contact')} value={contact.contactName} /> : null}
                        {contact?.phone ? (
                            <TouchableOpacity onPress={() => Linking.openURL(`tel:${contact.phone}`)} accessibilityRole="link" activeOpacity={0.7} testID="job-contact-phone">
                                <InfoRow icon={Phone} label={t('jobs.accepted.phone')} value={contact.phone} />
                            </TouchableOpacity>
                        ) : null}
                        {contact?.email ? (
                            <TouchableOpacity onPress={() => Linking.openURL(`mailto:${contact.email}`)} accessibilityRole="link" activeOpacity={0.7} testID="job-contact-email">
                                <InfoRow icon={Mail} label={t('jobs.accepted.email')} value={contact.email} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}

                {/* How it is paid: the first thing a technician asks. */}
                <View testID="job-pay" style={{ ...CARD, gap: 6 }}>
                    <InfoRow
                        icon={DollarSign}
                        label={t(byDay ? 'jobs.detail.paidByDay' : 'jobs.detail.paidByHour')}
                        value={payText(job, t)}
                        sub={t(byDay ? 'jobs.detail.dayNote' : 'jobs.detail.hourNote')}
                    />
                    {estimate ? <Text testID="job-estimate" className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.blue, marginLeft: 66 }}>{estimate}</Text> : null}
                </View>
                <View testID="job-pay-arrangement" className="flex-row" style={{ gap: 8, paddingHorizontal: 6, marginTop: -6 }}>
                    <Info size={15} color={JC.muted} style={{ marginTop: 2 }} />
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted, flex: 1 }}>{t('jobs.detail.payArrangement')}</Text>
                </View>

                {/* When you are needed: the day for a by-the-day opening; the days and hours for a by-the-hour one. */}
                <View testID="job-when" style={CARD}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{t(byDay ? 'jobs.detail.whenDay' : 'jobs.detail.whenHour')}</Text>
                    {structured ? (
                        <>
                            {days ? (
                                <InfoRow icon={CalendarDays} label={t('jobs.when.days')} value={days} sub={dateShort ? (range ? dateShort : t('jobs.when.from', { date: dateShort })) : undefined} />
                            ) : dateLong ? (
                                <InfoRow icon={CalendarDays} label={t(byDay && !range ? 'jobs.when.day' : 'jobs.when.dates')} value={range ? dateShort : dateLong}
                                    badge={rel ? t(`jobs.when.${rel}`) : undefined} testID="job-date" />
                            ) : null}
                            {hours ? (
                                <InfoRow icon={Clock} label={t('jobs.when.hours')} value={hours} sub={shift ? t(byDay ? 'jobs.detail.dayLength' : 'jobs.detail.shiftLength', { hours: shift }) : undefined} />
                            ) : dailyText ? (
                                <InfoRow icon={Clock} label={t('jobs.when.daily')} value={dailyText} />
                            ) : null}
                        </>
                    ) : (
                        <InfoRow icon={CalendarDays} label={t('jobs.when.schedule')} value={job.schedule} />
                    )}
                    {place ? <InfoRow icon={MapPin} label={t('jobs.when.where')} value={place} sub={away} /> : null}
                    {deadline && left !== null && left >= 0 ? (
                        <InfoRow testID="job-apply-by" icon={CalendarClock} label={t('jobs.when.applyBy')} value={deadline}
                            sub={left === 0 ? undefined : t('jobs.detail.deadlineLeft', { count: left })}
                            badge={left === 0 ? t('jobs.detail.lastDay') : left <= 2 ? t('jobs.detail.closingSoon') : undefined} />
                    ) : null}
                    {job.latitude != null && job.longitude != null ? (
                        <View style={{ gap: 6 }}>
                            <FixedLocationMap latitude={job.latitude} longitude={job.longitude} approximate seed={job.id} height={150} />
                            <Text testID="job-map-note" className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted }}>{t('jobs.detail.approxNote')}</Text>
                        </View>
                    ) : null}
                </View>

                {asks ? (
                    <View testID="job-asks" style={CARD}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{t('jobs.detail.asked')}</Text>
                        {job.positions ? <InfoRow icon={Users} label={t('jobs.detail.positions')} value={String(job.positions)} /> : null}
                        {job.experienceYears ? <InfoRow icon={History} label={t('jobs.detail.experience')} value={t('jobs.detail.experienceValue', { count: job.experienceYears })} /> : null}
                        {job.specialty ? <InfoRow icon={Wrench} label={t('jobs.detail.specialty')} value={job.specialty} /> : null}
                        {certs.length > 0 ? (
                            // ASE certifications wear the ASE mark; each one is a chip.
                            <InfoRow testID="job-certs" image={anyAse ? require('@/assets/brands/ase-logo.png') : undefined} icon={anyAse ? undefined : Award}
                                label={t(allAse ? 'jobs.detail.aseCerts' : 'jobs.detail.certifications')} value={t('jobs.detail.certCount', { count: certs.length })}>
                                <View className="flex-row flex-wrap" style={{ gap: 6, marginTop: 6 }}>
                                    {certs.map((c) => (
                                        <View key={c} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: JC.soft }}>
                                            <Text className="font-outfit-medium" style={{ ...TYPE.helper, color: JC.blue }}>{c}</Text>
                                        </View>
                                    ))}
                                </View>
                            </InfoRow>
                        ) : null}
                        {job.additionalRequirements?.trim() ? (
                            <View testID="job-also" style={{ gap: 4 }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.eyebrow, color: JC.muted }}>{t('jobs.detail.alsoRequired').toUpperCase()}</Text>
                                <Text className="font-outfit-regular" style={{ ...TYPE.body, color: JC.text }}>{job.additionalRequirements.trim()}</Text>
                            </View>
                        ) : null}
                    </View>
                ) : null}

                <View style={{ ...CARD, gap: 6 }}>
                    <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{t('jobs.about')}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.body, color: JC.muted }}>{job.description}</Text>
                </View>

                {/* The note that goes with the application. */}
                {job.applied ? null : (
                    <View style={{ ...CARD, gap: 8 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }}>{hidden ? t('jobs.detail.noteTitleAnon') : t('jobs.detail.noteTitle', { shop: label })}</Text>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted }}>{t('jobs.detail.noteHelp')}</Text>
                        <TextInput
                            value={message}
                            onChangeText={setMessage}
                            placeholder={t('jobs.apply.messagePlaceholder')}
                            placeholderTextColor="#9CA3AF"
                            multiline
                            maxLength={300}
                            textAlignVertical="top"
                            testID="job-apply-message"
                            className="font-outfit-regular"
                            style={{ minHeight: 96, backgroundColor: '#F8FAFD', borderRadius: 14, padding: 14, ...TYPE.body, color: '#111827', borderWidth: 1, borderColor: '#E2E8F0' }}
                        />
                        <Text className="font-outfit-regular" style={{ ...TYPE.caption, color: JC.muted, textAlign: 'right' }}>{message.length}/300</Text>
                    </View>
                )}

                <JobDisclaimer />
            </KeyboardAwareScrollView>

            <View style={FLOATING_FOOTER}>
                {declined ? (
                    <View testID="job-not-selected" style={{ ...footerButton, backgroundColor: '#E6EAF2' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('jobs.declined.button')}</Text>
                    </View>
                ) : job.applied ? (
                    // "Application sent" already says it above: while it can still be withdrawn the footer is just that button;
                    // once the business answered there is nothing to withdraw, so the "Applied" mark stays.
                    canWithdraw ? (
                        <TouchableOpacity onPress={withdraw} disabled={withdrawing} activeOpacity={0.85} testID="job-withdraw"
                            style={{ ...footerButton, backgroundColor: '#E6EAF2', opacity: withdrawing ? 0.6 : 1 }}>
                            <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('jobs.withdraw.button')}</Text>
                        </TouchableOpacity>
                    ) : (
                        <View testID="job-applied" style={{ ...footerButton, backgroundColor: JC.greenSoft, gap: 8 }}>
                            <Check size={20} color={JC.green} strokeWidth={3} />
                            <Text className="font-outfit-bold" style={{ ...TYPE.button, color: JC.green }}>{t(accepted ? 'jobs.accepted.button' : 'jobs.applied')}</Text>
                        </View>
                    )
                ) : (
                    <TouchableOpacity onPress={() => setSheet(true)} activeOpacity={0.85} style={FLOATING_CTA} testID="job-apply">
                        <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={footerButton}>
                            <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('jobs.apply.button')}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                )}
            </View>

            {/* Before it is sent: exactly what the shop will receive. */}
            <SlideModal visible={sheet} onClose={() => !sending && setSheet(false)}>
                <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 12 }} testID="job-apply-sheet">
                    <SheetHandle />
                    <Text className="font-outfit-bold" style={{ ...TYPE.section, color: JC.text }}>{hidden ? t('jobs.apply.titleAnon') : t('jobs.apply.title', { shop: label })}</Text>
                    <Text testID="job-apply-sending" className="font-outfit-semibold" style={{ ...TYPE.body, color: JC.text }}>{hidden ? t('jobs.apply.sharedAnon') : t('jobs.apply.shared', { shop: label })}</Text>
                    <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={{ gap: 12 }} bounces={false}>
                        {/* Who the business will see: the photo and the name, with the stars the platform gives them. */}
                        <View testID="job-apply-profile" className="flex-row items-center" style={{ gap: 14 }}>
                            <View className="rounded-full justify-center items-center overflow-hidden" style={{ width: 64, height: 64, backgroundColor: '#0047AB' }}>
                                {user?.profileImage ? (
                                    <Image source={{ uri: user.profileImage }} style={{ width: 64, height: 64 }} />
                                ) : (
                                    <Text className="font-outfit-bold" style={{ fontSize: 24, color: '#FFFFFF' }}>{initials}</Text>
                                )}
                            </View>
                            <View style={{ flex: 1, gap: 4 }}>
                                <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: JC.text }} numberOfLines={2}>{fullName}</Text>
                                {avg !== null && reviewCount > 0 ? (
                                    <View className="flex-row items-center" style={{ gap: 6 }}>
                                        <Stars rating={avg} size={15} />
                                        <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: JC.text }}>{t('appointments.list.card.ratingValue', { rating: avg.toFixed(1), count: reviewCount })}</Text>
                                    </View>
                                ) : null}
                            </View>
                        </View>
                        <View style={{ backgroundColor: JC.soft, borderRadius: 14, padding: 14, gap: 10 }}>
                            {shared.map((row) => (
                                <View key={row.key} className="flex-row" style={{ gap: 8 }}>
                                    <Check size={15} color={JC.blue} strokeWidth={3} style={{ marginTop: 3 }} />
                                    <View style={{ flex: 1 }}>
                                        <Text className="font-outfit-medium" style={{ ...TYPE.body, color: JC.text }}>{row.text}</Text>
                                        {row.sub ? <Text testID={`job-apply-${row.key}-sub`} className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted }}>{row.sub}</Text> : null}
                                    </View>
                                </View>
                            ))}
                            {message.trim() ? (
                                <View className="flex-row" style={{ gap: 8 }}>
                                    <Check size={15} color={JC.blue} strokeWidth={3} style={{ marginTop: 3 }} />
                                    <Text className="font-outfit-medium" style={{ ...TYPE.body, color: JC.text, flex: 1 }} numberOfLines={3}>{t('jobs.apply.yourNote', { note: message.trim() })}</Text>
                                </View>
                            ) : null}
                        </View>
                    </ScrollView>
                    {problem ? <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#B91C1C' }}>{problem}</Text> : null}
                    <TouchableOpacity onPress={send} disabled={sending} activeOpacity={0.85} style={[CONFIRM_CTA, { opacity: sending ? 0.6 : 1 }]} testID="job-apply-send">
                        <LinearGradient colors={[...CONFIRM_GRADIENT]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={footerButton}>
                            {sending ? <ActivityIndicator color="white" style={{ marginRight: 10 }} /> : null}
                            <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('jobs.apply.send')}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            </SlideModal>
        </View>
    );
}
