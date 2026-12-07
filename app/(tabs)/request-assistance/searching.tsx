import { HeaderBell } from '@/components/HeaderBell';
import { FONT } from '@/lib/ui/fonts';
import { useAppointments } from '@/context/AppointmentsContext';
import { ROUNDED_HEADER } from '@/lib/ui/header';
import { RequestVinCheckModal } from '@/components/video/RequestVinCheckModal';
import { isCancelledStatus } from '@/context/AppointmentsContext';
import { useSocket } from '@/context/SocketContext';
import { useRequestObdVinCheck } from '@/hooks/useRequestObdVinCheck';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from "expo-router/react-navigation";
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Clock, Zap, Car, MapPin, DollarSign, Timer } from 'lucide-react-native';
import { formatMoney } from '@/lib/payments/paymentSource';
import { AssistanceRequest } from '@/lib/dao/interfaces';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { refLabel } from '@/lib/refCode';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faWrench } from '@fortawesome/free-solid-svg-icons';
import { appAlert } from '@/lib/ui/appAlert';

/** Matches ASSISTANCE_SEARCH_TIMEOUT_MINUTES (default 45) in appointments-service. */
const SEARCH_TIMEOUT_SECONDS = 45 * 60;

export default function SearchingScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const params = useLocalSearchParams();
    const { requestId, type } = params;
    const { lastMessage, clearChatHistory } = useSocket();
    const { getAppointmentById } = useAppointments();

    const STEPS = [
        { title: t('requestAssistance.searching.step1Title'), subtitle: t('requestAssistance.searching.step1Subtitle') },
        { title: t('requestAssistance.searching.step2Title'), subtitle: t('requestAssistance.searching.step2Subtitle') },
        type === 'videocall'
            ? { title: t('requestAssistance.searching.step3VideoTitle'), subtitle: t('requestAssistance.searching.step3VideoSubtitle') }
            : { title: t('requestAssistance.searching.step3Title'), subtitle: t('requestAssistance.searching.step3Subtitle') },
    ];

    const [spinValue] = useState(new Animated.Value(0));
    const [pulseValue] = useState(new Animated.Value(0));
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [activeStep, setActiveStep] = useState(0);
    const [requestData, setRequestData] = useState<AssistanceRequest | null>(null);
    const isFocused = useIsFocused();
    // A video call may carry an OBD scanner report; once it is read, its VIN is checked against the vehicle.
    const vinCheck = useRequestObdVinCheck(requestId as string | undefined, type === 'videocall');

    // Hands off to Mechanic Found once. This screen can stay mounted under it
    // (a tapped push opens Mechanic Found on top), and `replace` acts on the
    // focused route — repeating it swapped that screen for a fresh one forever.
    const handedOff = useRef(false);
    const goToMechanicFound = useCallback(() => {
        if (handedOff.current || !requestId) return;
        handedOff.current = true;
        router.replace({
            pathname: '/request-assistance/mechanic-found',
            params: { requestId: requestId as string }
        });
    }, [requestId, router]);

    const getTitle = () => {
        switch (type) {
            case 'immediate': return t('requestAssistance.header.immediate');
            case 'scheduled': return t('requestAssistance.header.scheduled');
            case 'videocall': return t('requestAssistance.header.videoCall');
            case 'witness': return t('requestAssistance.header.accident');
            default: return t('requestAssistance.header.default');
        }
    };

    const getBadgeText = () => {
        switch (type) {
            case 'immediate': return t('requestAssistance.badge.immediate');
            case 'scheduled': return t('requestAssistance.badge.scheduled');
            case 'videocall': return t('requestAssistance.badge.videoCall');
            case 'witness': return t('requestAssistance.badge.accident');
            default: return t('requestAssistance.badge.default');
        }
    };

    // Counted from the request's createdAt, not from when this screen mounted,
    // so leaving and coming back does not restart it. Immediate requests and
    // video calls asked for now are capped: the backend's SearchExpiryService
    // cancels them once SEARCH_TIMEOUT_SECONDS pass with nobody taking them.
    // The appointments list already has createdAt, so the timer starts at the real
    // elapsed time on the first frame instead of 00:00 until the fetch returns.
    const knownCreatedAt = requestData?.createdAt ?? getAppointmentById(requestId as string)?.createdAt;
    const startedAtMs = knownCreatedAt ? new Date(knownCreatedAt).getTime() : null;
    const isTimeBoxed =
        requestData?.assistanceType === 'immediate' ||
        (requestData?.assistanceType === 'videocall' && requestData?.startNow === true);

    useEffect(() => {
        if (startedAtMs === null || Number.isNaN(startedAtMs)) return;
        const tick = () => {
            const seconds = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
            setElapsedSeconds(isTimeBoxed ? Math.min(seconds, SEARCH_TIMEOUT_SECONDS) : seconds);
        };
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [startedAtMs, isTimeBoxed]);

    // Out of time, or already canceled by the backend: tell the owner once and
    // leave. If the sweep has not run yet, cancel it from here.
    const expiredHandled = useRef(false);
    const handleExpired = useCallback(async (alreadyCanceled: boolean) => {
        if (expiredHandled.current || handedOff.current || !requestId) return;
        expiredHandled.current = true;
        if (!alreadyCanceled) {
            try {
                const latest = await assistanceDAO.getById(requestId as string);
                if (latest?.status === 'offered') {
                    expiredHandled.current = false;
                    goToMechanicFound();
                    return;
                }
                if (latest?.status === 'pending') {
                    await assistanceDAO.updateStatus(requestId as string, '', 'cancelled');
                }
            } catch (error) {
                console.error('Failed to cancel expired request:', error);
            }
        }
        clearChatHistory(requestId as string);
        appAlert(t('requestAssistance.searching.expiredAlert'));
        router.replace('/(tabs)/dashboard');
    }, [requestId, goToMechanicFound, clearChatHistory, router, t]);

    useEffect(() => {
        if (isTimeBoxed && elapsedSeconds >= SEARCH_TIMEOUT_SECONDS && isFocused) handleExpired(false);
    }, [isTimeBoxed, elapsedSeconds, isFocused, handleExpired]);

    // Progress follows the real elapsed time, so coming back later does not replay it from step 1.
    useEffect(() => {
        setActiveStep(Math.min(2, Math.floor(elapsedSeconds / 3)));
    }, [elapsedSeconds]);

    useEffect(() => {
        Animated.loop(
            Animated.timing(spinValue, {
                toValue: 1,
                duration: 1200,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        ).start();

        Animated.loop(
            Animated.timing(pulseValue, {
                toValue: 1,
                duration: 2500,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        ).start();
    }, []);

    // Fallback: poll every 5s for status changes (in case WebSocket drops).
    // Only while this screen is the one on top.
    useFocusEffect(
        useCallback(() => {
            const checkCurrentStatus = async () => {
                if (!requestId || handedOff.current) return;
                try {
                    const data = await assistanceDAO.getById(requestId as string);
                    if (data) setRequestData(data);
                    if (data && data.status === 'offered') goToMechanicFound();
                    // Canceled by the backend's 45-minute sweep while we were away.
                    if (data && isCancelledStatus(data.status) && data.createdAt &&
                        Date.now() - new Date(data.createdAt).getTime() >= SEARCH_TIMEOUT_SECONDS * 1000) {
                        handleExpired(true);
                    }
                } catch (error) {
                    console.error('Failed to check status:', error);
                }
            };

            // Check immediately, then every 5 seconds
            checkCurrentStatus();
            const interval = setInterval(checkCurrentStatus, 5000);
            return () => clearInterval(interval);
        }, [requestId, goToMechanicFound, handleExpired])
    );

    // Real-time listener for status updates
    useEffect(() => {
        if (!isFocused) return;
        if (lastMessage && lastMessage.type === 'assistance_update') {
            const payload = lastMessage.payload;
            // Check if this update is for our current request
            if ((payload.id === requestId || payload.requestId === requestId) && payload.status === 'offered') {
                console.log('[SearchingScreen] Received offer via socket!');
                goToMechanicFound();
            }
            if ((payload.id === requestId || payload.requestId === requestId) && payload.reason === 'search_expired') {
                handleExpired(true);
            }
        }
    }, [lastMessage, requestId, isFocused, goToMechanicFound, handleExpired]);

    const spin = spinValue.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    // Ripple/expansion effect: scales up significantly and fades out continuously
    const rippleScale = pulseValue.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 2.8],
    });

    const rippleOpacity = pulseValue.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0],
    });

    const handleCancel = async () => {
        if (requestId) {
            try {
                // Also update the backend status to 'cancelled'
                await assistanceDAO.updateStatus(requestId as string, '', 'cancelled');
                clearChatHistory(requestId as string);
                appAlert(t('requestAssistance.searching.cancelledAlert'));
                router.replace('/(tabs)/dashboard');
            } catch (error) {
                console.error('Failed to cancel request:', error);
                appAlert(t('requestAssistance.searching.cancelErrorAlert'));
            }
        }
    };

    const handleBackToMenu = () => {
        router.replace('/(tabs)/dashboard');
    };

    return (
        <View className="flex-1" style={{ backgroundColor: '#F4F6FC' }}>
            {/* Custom Header */}
            <View className="px-[20px] pt-20 pb-2 flex-row items-center justify-between" style={[ROUNDED_HEADER, { paddingTop: 63 }]}>
                <TouchableOpacity onPress={() => router.back()}>
                    <View className="rounded-full justify-center items-center" style={{ width: 30, height: 30, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 }}>
                        <ChevronLeft size={16} color="#0047AB" />
                    </View>
                </TouchableOpacity>
                <Text style={{ fontFamily: FONT.medium, fontSize: 18, color: '#1A1A1A', flex: 1, textAlign: 'center' }}>
                    {getTitle()}
                </Text>
                <HeaderBell />
            </View>

            <ScrollView className="flex-1 px-[20px]" contentContainerStyle={{ paddingTop: 32 }} showsVerticalScrollIndicator={false}>
                <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                    <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
                        {t('requestAssistance.searching.badge')}
                    </Text>
                </View>

                <Text className="text-gray-900 font-outfit-medium text-3xl mb-2">{t('requestAssistance.searching.title')}</Text>

                <Text className="text-gray-500 font-outfit-regular text-base mb-6">
                    {t('requestAssistance.searching.subtitle')}
                </Text>

                <View className="items-center mb-6">
                    <View style={{ width: '100%', borderRadius: 24, shadowColor: '#2B66F8', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 10 }}>
                        <LinearGradient
                            colors={['#2B66F8', '#081E72']}
                            start={{ x: 0, y: 1 }}
                            end={{ x: 1, y: 0 }}
                            style={{ width: '100%', borderRadius: 24, padding: 24 }}
                        >
                        {/* Badge */}
                        <View className="flex-row items-center gap-1.5 mb-4 px-3 py-1.5 rounded-full self-center" style={{ backgroundColor: 'rgba(255, 255, 255, 0.2)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.3)' }}>
                            <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#10B981' }} />
                            <Text className="text-white font-outfit-semibold text-xs tracking-widest">
                                {t('requestAssistance.searching.searchingNearby')}
                            </Text>
                        </View>

                        {/* Timer */}
                        <View className="flex-row items-center justify-center mb-4">
                            <Text className="text-white font-outfit-bold" style={{ fontSize: 48 }}>
                                {startedAtMs === null || Number.isNaN(startedAtMs)
                                    ? '--:--'
                                    : `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`}
                            </Text>
                        </View>

                        {/* Average match time */}
                        <Text className="text-white text-center font-outfit-regular text-base mb-6">
                            {t('requestAssistance.searching.averageMatchTime')}
                        </Text>
                        {isTimeBoxed && (
                            <Text className="text-white text-center font-outfit-regular text-[16px] mb-6" style={{ marginTop: -16, opacity: 0.8 }}>
                                {t('requestAssistance.searching.maxWait')}
                            </Text>
                        )}

                        </LinearGradient>
                    </View>

                    {/* Progress Steps */}
                    <View className="w-full gap-3 mb-4 mt-8">
                        {STEPS.map((step, index) => {
                            const isActive = activeStep === index;
                            const isDone = activeStep > index;

                            return (
                                <View
                                    key={step.title}
                                    className={`flex-row items-center p-4 rounded-2xl ${isActive ? 'bg-white border-2' : 'bg-white'}`}
                                    style={{
                                        borderColor: isActive ? '#0047AB' : '#E5E7EB',
                                        shadowColor: '#0E2F8A',
                                        shadowOffset: { width: 0, height: 4 },
                                        shadowOpacity: 0.08,
                                        shadowRadius: 8,
                                        elevation: 4,
                                    }}
                                >
                                    {isDone ? (
                                        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: '#ECFDF5', justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
                                            <Ionicons name="checkmark" size={26} color="#10B981" />
                                        </View>
                                    ) : isActive ? (
                                        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: '#EEF2FF', justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
                                            <Animated.View
                                                style={{
                                                    width: 34,
                                                    height: 34,
                                                    borderRadius: 17,
                                                    borderWidth: 3,
                                                    borderColor: '#DBE4FF',
                                                    borderTopColor: '#0047AB',
                                                    transform: [{ rotate: spin }],
                                                }}
                                            />
                                        </View>
                                    ) : (
                                        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
                                            <Text className="font-outfit-bold" style={{ fontSize: 18, color: '#9CA3AF' }}>{index + 1}</Text>
                                        </View>
                                    )}
                                    <View className="flex-1">
                                        <Text className="font-outfit-semibold text-[17px] text-gray-900">{step.title}</Text>
                                        <Text className="font-outfit-regular text-[14px] text-gray-500">{step.subtitle}</Text>
                                    </View>
                                </View>
                            );
                        })}
                    </View>

                </View>

                {/* Request Summary Grid */}
                <View
                    className="bg-white rounded-2xl mb-8"
                    style={{
                        shadowColor: '#0E2F8A',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.08,
                        shadowRadius: 8,
                        elevation: 3,
                    }}
                >
                    {/* Header */}
                    <View className="px-5 py-4 border-b border-gray-100">
                        <Text className="font-outfit-bold text-lg text-gray-900">{t('requestAssistance.searching.yourRequest')}</Text>
                    </View>

                    {/* Service */}
                    <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                        <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                            <Zap size={20} color="#0047AB" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base text-gray-500">{t('requestAssistance.searching.service')}</Text>
                            <Text className="font-outfit-semibold text-base text-gray-900">{getTitle()}</Text>
                        </View>
                    </View>

                    {/* Vehicle */}
                    <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                        <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                            <Car size={20} color="#0047AB" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base text-gray-500">{t('requestAssistance.searching.vehicle')}</Text>
                            <Text className="font-outfit-semibold text-base text-gray-900">{requestData?.car || '—'}</Text>
                        </View>
                    </View>

                    {/* Video call: no location; how long it lasts */}
                    {type === 'videocall' ? (
                    <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                        <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                            <Timer size={20} color="#0047AB" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base text-gray-500">{t('requestAssistance.searching.duration')}</Text>
                            <Text className="font-outfit-semibold text-base text-gray-900">{requestData?.durationMinutes ? t('requestAssistance.when.durationValue', { count: requestData.durationMinutes }) : '—'}</Text>
                        </View>
                    </View>

                    ) : (
                    <>
                    {/* Location */}
                    <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                        <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                            <MapPin size={20} color="#0047AB" />
                        </View>
                        {/* An address is long: the label sits above it, and the address has the whole width to wrap. */}
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base text-gray-500">{t('requestAssistance.searching.location')}</Text>
                            <Text className="font-outfit-semibold text-base text-gray-900" numberOfLines={2}>{requestData?.address || '—'}</Text>
                        </View>
                    </View>

                    </>
                    )}

                    {/* Budget */}
                    <View className="flex-row items-center px-5 py-4">
                        <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                            <DollarSign size={20} color="#0047AB" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base text-gray-500">{t('requestAssistance.searching.budget')}</Text>
                            <Text className="font-outfit-semibold text-base text-gray-900">{type === 'videocall' && Number(requestData?.price) > 0 ? formatMoney(requestData?.price) : requestData?.budget || '—'}</Text>
                        </View>
                    </View>
                </View>

                <TouchableOpacity
                    onPress={handleCancel}
                    className="w-full py-4 mb-8 flex-row items-center justify-center border-2"
                    style={{ borderColor: '#FCA5A5', borderRadius: 10, backgroundColor: '#FEF0F0' }}
                >
                    <Text className="font-outfit-bold text-lg" style={{ color: '#CF6B6B' }}>{t('requestAssistance.searching.cancelRequest')}</Text>
                </TouchableOpacity>

                <View className="mt-4 pb-6">
                    <Text className="text-[13px] text-[#6B7490] text-center font-outfit-medium">
                        {t('requestAssistance.searching.footer')}
                    </Text>
                    {/* The request's own short code (AS-XXXXXX), the one support and every card use. */}
                    {requestId ? (
                        <Text selectable className="text-center" style={{ marginTop: 2, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13, letterSpacing: 0.4, color: '#8C96AE' }} testID="searching-ref-code">
                            {refLabel(requestData?.refCode ?? getAppointmentById(requestId as string)?.refCode, requestId as string)}
                        </Text>
                    ) : null}
                </View>
            </ScrollView>

            {vinCheck.check && isFocused && !handedOff.current ? (
                <RequestVinCheckModal
                    requestId={requestId as string}
                    variant={vinCheck.check.variant}
                    obdVin={vinCheck.check.vin}
                    vehicleVin={requestData?.vehicle?.vin}
                    onContinue={vinCheck.dismiss}
                    onReplaced={vinCheck.replaced}
                    onCancelRequest={() => {
                        vinCheck.dismiss();
                        handleCancel();
                    }}
                />
            ) : null}
        </View>
    );
}
