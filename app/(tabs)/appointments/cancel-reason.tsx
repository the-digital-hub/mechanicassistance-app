import { useAppointments } from '@/context/AppointmentsContext';
import { useSocket } from '@/context/SocketContext';
import { useUser } from '@/context/UserContext';
import { isProviderUser } from '@/lib/roles/activeRole';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { goBackOr } from '@/lib/navigation/goBackOr';
import { LinearGradient } from 'expo-linear-gradient';
import { Circle, Info } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { TYPE } from '@/lib/ui/type';
import { appAlert } from '@/lib/ui/appAlert';
import { ApiError } from '@/lib/api/types';

/** The technician's reasons for dropping a job. */
const TECHNICIAN_REASON_IDS = [
    'noLongerAvailable',
    'tooFarAway',
    'acceptedAnotherJob',
    'vehicleIssue',
    'missingTools',
    'personalEmergency',
    'other',
];

/** The vehicle owner's reasons for cancelling their own request. */
const OWNER_REASON_IDS = [
    'solved',
    'foundOtherHelp',
    'takingTooLong',
    'priceTooHigh',
    'wrongInfo',
    'changedMind',
    'other',
];

export default function CancelReasonScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { id } = useLocalSearchParams();
    const { cancelAppointment, getAppointmentById, isLoading } = useAppointments();
    const { clearChatHistory } = useSocket();
    const { user } = useUser();
    // The same screen serves both sides, but the reasons, the wording and the consequence are not the same: the owner cancels a request they
    // made (free until the technician is on the way, then the charge goes to review); the technician drops a job (their acceptance rate).
    const isTechnician = isProviderUser(user);
    const scope = isTechnician ? 'appointments.cancelReason' : 'appointments.cancelReason.owner';
    const REASON_IDS = isTechnician ? TECHNICIAN_REASON_IDS : OWNER_REASON_IDS;
    const [selectedReason, setSelectedReason] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    // Set once the cancellation went through: the screen is on its way out and must not redirect itself on top of that.
    const [done, setDone] = useState(false);

    const REASONS = REASON_IDS.map((reasonId) => t(`${scope}.reasons.${reasonId}`));

    // This screen only makes sense for a request that is still there to cancel. A stale one (the stack kept it after the request was cancelled
    // or finished, or it was reopened without an id) is left for the list instead of being shown: tapping the Appointments tab with no
    // appointment must not land on "Why are you canceling?".
    const appointmentId = Array.isArray(id) ? id[0] : id;
    const appointment = appointmentId ? getAppointmentById(appointmentId) : undefined;
    const alreadyOver = !!appointment && ['cancelled', 'canceled', 'completed'].includes(appointment.status);
    const stale = !submitting && !done && (!appointmentId || alreadyOver || (!isLoading && !appointment));
    useEffect(() => {
        if (stale) router.replace('/(tabs)/appointments');
    }, [stale, router]);

    const handleDone = async () => {
        if (!selectedReason || !appointmentId || submitting) return;
        setSubmitting(true);
        try {
            await cancelAppointment(appointmentId, selectedReason);
            clearChatHistory(appointmentId);
            // Back to the list by popping this screen (and the detail it came from) instead of navigating to it: `navigate` no longer pops a
            // stack in React Navigation 8, so it left this screen underneath, and the next tap on the tab could show it again.
            setDone(true);
            router.dismissTo('/(tabs)/appointments');
        } catch (error) {
            // Stay here: the request is still active, and the person has to know it (and can try again). The server's reason goes under the message.
            const reason = error instanceof ApiError ? error.message : '';
            appAlert(t('appointments.cancelReason.failedTitle'), [t('appointments.cancelReason.failed'), reason].filter(Boolean).join('\n\n'), undefined, { tone: 'danger' });
        } finally {
            setSubmitting(false);
        }
    };

    if (stale) return null;

    return (
        <View className="flex-1" style={{ backgroundColor: '#F6F8FC' }}>
            <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
                <View className="px-[20px] pt-4">
                    {/* Section Badge */}
                    <View style={{ marginTop: 18 }}>
                      <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="font-outfit-bold" style={{ ...TYPE.eyebrow, color: '#1E56E3' }}>
                            {t('appointments.cancelReason.badge')}
                        </Text>
                    </View>
                    </View>

                    {/* Title */}
                    <Text className="font-outfit-bold mb-2" style={{ fontSize: 26, lineHeight: 31, letterSpacing: -0.7, color: '#0B1530' }}>
                        {t(`${scope}.title`)}
                    </Text>

                    {/* Subtitle */}
                    <Text className="font-outfit-regular mb-6" style={{ ...TYPE.helper, color: '#6B7490' }}>
                        {t(`${scope}.subtitle`)}
                    </Text>

                    {/* Reasons List — one soft card per option, no divider lines between them */}
                    <View className="mb-6" style={{ gap: 8 }}>
                        {REASONS.map((reason) => {
                            const selected = selectedReason === reason;
                            return (
                                <TouchableOpacity
                                    key={reason}
                                    onPress={() => setSelectedReason(reason)}
                                    activeOpacity={0.7}
                                    className="px-4 flex-row items-center gap-3"
                                    style={{
                                        minHeight: 56,
                                        borderRadius: 16,
                                        backgroundColor: selected ? '#EAF1FF' : '#FFFFFF',
                                        borderWidth: 1.5,
                                        borderColor: selected ? '#1E56E3' : 'transparent',
                                        shadowColor: '#0E2F8A',
                                        shadowOffset: { width: 0, height: 3 },
                                        shadowOpacity: selected ? 0 : 0.06,
                                        shadowRadius: 8,
                                        elevation: selected ? 0 : 1,
                                    }}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected }}
                                >
                                    <Circle
                                        size={20}
                                        color={selected ? '#0047AB' : '#D1D5DB'}
                                        fill={selected ? '#0047AB' : 'transparent'}
                                    />
                                    <Text className="flex-1 font-outfit-medium" style={{ ...TYPE.option, color: selected ? '#0B2A8E' : '#0B1530' }}>
                                        {reason}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Buttons */}
                    <View className="gap-3">
                        {/* Cancel Request Button */}
                        <TouchableOpacity
                            onPress={handleDone}
                            disabled={!selectedReason || submitting}
                            activeOpacity={0.8}
                        >
                            <LinearGradient
                                colors={selectedReason ? ['#CF6B6B', '#CF6B6B'] : ['#FECACA', '#FECACA']}
                                start={{ x: 0, y: 1 }}
                                end={{ x: 1, y: 0 }}
                                style={{
                                    borderRadius: 14,
                                    minHeight: 54,
                                    paddingHorizontal: 16,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    opacity: selectedReason ? 1 : 0.6,
                                }}
                            >
                                <Text className="text-white font-outfit-bold text-center" style={TYPE.button}>{t('appointments.list.cancelModalTitle')}</Text>
                            </LinearGradient>
                        </TouchableOpacity>

                        {/* Keep Request Button */}
                        <TouchableOpacity
                            onPress={() => goBackOr(router, '/(tabs)/appointments')}
                            activeOpacity={0.8}
                        >
                            <View
                                style={{
                                    borderRadius: 14,
                                    minHeight: 54,
                                    paddingHorizontal: 16,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: '#EFF6FF',
                                }}
                            >
                                <Text className="font-outfit-bold text-center" style={{ ...TYPE.button, color: '#1E56E3' }}>{t('appointments.cancelReason.keepRequest')}</Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Consequence, as a footnote under the buttons: quiet, but read before confirming. */}
                    <View className="flex-row items-start gap-2.5 mt-5 px-1">
                        <Info size={16} color="#8C96AE" style={{ marginTop: 2 }} />
                        <Text className="flex-1 font-outfit-regular" style={{ ...TYPE.helper, color: '#6B7490' }}>
                            {t(`${scope}.infoMessage`)}
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}
