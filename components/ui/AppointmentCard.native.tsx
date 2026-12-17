import { useAcceptedSlot } from '@/lib/scheduled/slot';
import { Appointment } from '@/context/AppointmentsContext';
import { useUser } from '@/context/UserContext';
import { useOwnerVehicleIds } from '@/hooks/useOwnerVehicle';
import { haversineDistanceKm, kmToMiles } from '@/lib/utils';
import { refLabel } from '@/lib/refCode';
import { useIssueLabel } from '@/lib/i18n/requestIssueLabel';
import { approximateArea, coarseAddress } from '@/lib/maps/approximateLocation';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Building2, Calendar, Car, Clock, FileText, Gauge, KeyRound, MapPin, MessageSquare, Route, Star, Timer, Wallet } from 'lucide-react-native';
import { VehicleIdsRow } from '@/components/scheduled/ui';
import { useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Platform, Text, TouchableOpacity, View } from 'react-native';
import { shareServiceReportPdf } from '@/components/on-site/FinalReportActions';
import { appAlert } from '@/lib/ui/appAlert';
import { LinearGradient } from 'expo-linear-gradient';
import { formatLocalDateTime, videoCallBookedLabel } from '@/lib/video/videoCallTime';
import { useOpenOfferCount } from '@/hooks/useOpenOfferCount';
import { BANNER_COLORS, getCardState, getTypeBar, isPastState, stateTextKey } from './appointmentCardTheme';
import { FixedLocationMap } from './FixedLocationMap';
import { ScrollPressGuardContext } from '@/hooks/useScrollPressGuard';
import { AppointmentMechanic, useAppointmentCompany, useAppointmentMechanic } from '@/hooks/useAppointmentMechanic';
import { extrasSum, useApprovedExtras } from '@/hooks/useApprovedExtras';
import { useCallExtraMinutes } from '@/hooks/useCallExtraMinutes';
import { TranscriptCard, useHasTranscript } from '@/components/video/TranscriptCard';
import { Stars } from '@/components/offer/OfferSections';
import { useCountdown } from '@/hooks/useCountdown';
import { chatAvailability } from '@/lib/chat/chatAvailability';
import { InfoRows } from '@/components/ui/CardInfoRows';
import { RequestIdRow } from '@/components/ui/RequestIdRow';
import { cancelAction } from '@/lib/appointments/cancelPolicy';
import { isLocksmithRequest } from '@/lib/locksmith/draft';
import { isTowingRequest } from '@/lib/towing/offers';
import { isRemoteAddress, localizedAddress } from '@/lib/ui/remoteAddress';
import { vehicleName } from '@/lib/vehicle';

interface AppointmentCardProps {
    appointment: Appointment;
    onCancel: (id: string) => void;
    /** Room kept free at the right of the title, for something drawn over the card's corner (the list's X). */
    reserveRight?: number;
}

const C = {
    blue: '#1E56E3',
    blueSoft: '#EAF1FF',
    blueSofter: '#F4F8FF',
    text: '#0B1530',
    muted: '#6B7490',
    mutedLight: '#8C96AE',
    borderSoft: '#EEF2FA',
    page: '#F6F8FC',
    red: '#CF6B6B',
    pastTile: '#EEF1F6',
};

/** A mechanic's offer waits for the owner only while it is held: how long is left, in the card of the offer. */
function OfferHeldBanner({ expiresAt }: { expiresAt: string }) {
    const { t } = useTranslation();
    const deadline = useMemo(() => {
        const ms = new Date(expiresAt).getTime();
        return Number.isFinite(ms) ? ms : null;
    }, [expiresAt]);
    const left = useCountdown(deadline);
    if (deadline === null || left <= 0) return null;
    const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    // One line: the clock and "Offer held for 3:58". What it means is said once, in the heading of the offers block.
    return (
        <View className="flex-row items-center mt-3" style={{ gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FEF4E2' }} testID="offer-held-banner">
            <Clock size={18} color="#F08A1C" />
            <Text className="font-outfit-bold text-[15px]" style={{ color: '#8A5A12' }}>{t('requestAssistance.mechanicFound.heldFor', { time })}</Text>
        </View>
    );
}

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

function TechnicianRow({ mechanic, label, onMessage, messageLabel, chatClosed = false , company = null }: {
    /** The company a tow or locksmith provider works through, shown under the person. */
    company?: string | null;
    mechanic: AppointmentMechanic;
    label: string;
    onMessage?: () => void;
    messageLabel: string;
    /** The job ended: the chat button is greyed and blocked. */
    chatClosed?: boolean;
}) {
    const { t } = useTranslation();
    return (
        <View className="flex-row items-center bg-white" style={{ gap: 10, borderRadius: 14, paddingVertical: 8, paddingLeft: 10, paddingRight: 8, borderWidth: 1, borderColor: C.borderSoft }}>
            {mechanic.profileImage ? (
                <Image source={{ uri: mechanic.profileImage }} style={{ width: 38, height: 38, borderRadius: 19 }} />
            ) : (
                <LinearGradient
                    colors={['#4A7BFF', '#0B2A8E']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}
                >
                    <Text className="font-outfit-bold text-[13px] text-white">{mechanic.initials ?? '?'}</Text>
                </LinearGradient>
            )}
            <View className="flex-1">
                <Text className="font-outfit-bold text-[12px] uppercase" style={{ color: C.muted, letterSpacing: 0.8 }}>{label}</Text>
                <View className="flex-row items-center" style={{ gap: 6, marginTop: 1 }}>
                    <Text className="font-outfit-bold text-[15px] flex-shrink" style={{ color: C.text, letterSpacing: -0.2 }} numberOfLines={1}>
                        {mechanic.displayName ?? t('requestAssistance.mechanicFound.technicianFallback')}
                    </Text>
                    {mechanic.avgRating != null ? (
                        <View className="flex-row items-center" style={{ gap: 4 }}>
                            <Stars rating={mechanic.avgRating} />
                            <Text className="font-outfit-semibold text-[13px]" style={{ color: C.muted }}>
                                {t('appointments.list.card.ratingValue', { rating: Number(mechanic.avgRating).toFixed(1), count: mechanic.ratingCount })}
                            </Text>
                        </View>
                    ) : (
                        <Text className="font-outfit-semibold text-[13px]" style={{ color: C.muted }}>{t('appointments.list.card.noRatings')}</Text>
                    )}
                </View>
                {company ? (
                    <View className="flex-row items-center" style={{ gap: 5, marginTop: 1 }} testID="card-provider-company">
                        <Building2 size={14} color={C.muted} />
                        <Text className="font-outfit-semibold text-[13px] flex-shrink" style={{ color: C.muted }} numberOfLines={1}>{company}</Text>
                    </View>
                ) : null}
            </View>
            {onMessage && (
                <TouchableOpacity
                    accessibilityLabel={messageLabel}
                    onPress={onMessage}
                    disabled={chatClosed}
                    accessibilityState={{ disabled: chatClosed }}
                    activeOpacity={0.8}
                    className="items-center justify-center"
                    style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: chatClosed ? '#F1F3F8' : C.blueSoft }}
                >
                    <MessageSquare size={17} color={chatClosed ? '#A8B0C2' : C.blue} />
                </TouchableOpacity>
            )}
        </View>
    );
}

export function AppointmentCard({ appointment: base, onCancel, reserveRight = 0 }: AppointmentCardProps) {
    // A scheduled service is booked for the time the provider offered, not the window the owner asked for.
    const slot = useAcceptedSlot(base.id, (base.assistanceType ?? base.type) === 'scheduled' && base.source === 'appointment');
    const appointment = useMemo(() => (slot ? { ...base, date: slot.start } : base), [base, slot]);
    const router = useRouter();
    const guardPress = useContext(ScrollPressGuardContext);
    const { t: baseT, i18n } = useTranslation();
    // A tow says tow truck and tow provider where the card would say technician: its texts ask for the `_towing` variant of a key.
    const isTow = isTowingRequest(appointment);
    const isLocksmith = isLocksmithRequest(appointment);
    const t = useMemo<typeof baseT>(() => (isTow ? (((key: string, options?: Record<string, unknown>) => baseT(key as never, { ...options, context: 'towing' } as never)) as unknown as typeof baseT) : baseT), [baseT, isTow]);
    const { user } = useUser();
    const isMechanic = user?.role === 'mechanic';
    // What is wrong, read from the catalog in this person's language (the stored title keeps the customer's).
    const issueLabel = useIssueLabel(appointment.vehicleIssues);
    const isVideoCall = (appointment.assistanceType ?? appointment.type) === 'videocall';
    const hasLocation = !!appointment.locationLat && !!appointment.locationLng;

    const [distanceKm, setDistanceKm] = useState<number | null>(null);

    // A mechanic's distance is measured to the approximate zone, not the real
    // point: an exact distance from a known position would give it back.
    useEffect(() => {
        if (isVideoCall || !hasLocation) return;
        const target = isMechanic
            ? approximateArea(appointment.locationLat!, appointment.locationLng!, appointment.id)
            : { latitude: appointment.locationLat!, longitude: appointment.locationLng! };
        Location.getLastKnownPositionAsync().then((pos) => {
            if (pos) {
                setDistanceKm(haversineDistanceKm(pos.coords.latitude, pos.coords.longitude, target.latitude, target.longitude));
            }
        }).catch(() => { /* permission not granted yet — leave null */ });
    }, [isVideoCall, hasLocation, isMechanic, appointment.id, appointment.locationLat, appointment.locationLng]);

    const state = getCardState(appointment);
    const isPast = isPastState(state);
    // The same rule as the detail: awaiting confirmation / disputed have their own flow; a technician's unanswered offer is withdrawn, not cancelled.
    const cancelKind = cancelAction(appointment, user?.role === 'mechanic');
    // A canceled job has no detail screen to open: its card and CTA stay inert.
    const isCanceled = state === 'canceled';
    // The owner's scheduled request that already has quotes says so, in green: it is waiting for their answer, not for providers.
    const quotesReceived = useOpenOfferCount(appointment.id, !isMechanic && state === 'waitingQuotes');
    const status = BANNER_COLORS[quotesReceived > 0 ? 'completed' : state];
    const typeBar = getTypeBar(appointment);
    const TypeIcon = typeBar.icon;

    /**
     * A row still sourced from assistance_requests has no appointment detail
     * screen — /appointments/[id] assumes an accepted job. Send each role to the
     * screen that can actually act on the request.
     */
    const openDetail = () => {
        // A finished job opens its receipt (each role sees its own side), not the request.
        if (state === 'completed') {
            router.push({ pathname: '/(tabs)/appointments/receipt/[id]' as any, params: { id: appointment.id } });
            return;
        }
        if (appointment.source === 'assistance') {
            if (isMechanic) {
                router.push({
                    pathname: '/(tabs)/assist/[id]' as any,
                    params: {
                        id: appointment.id,
                        type: appointment.type,
                        assistanceType: appointment.assistanceType ?? '',
                        title: appointment.title,
                        car: appointment.car,
                        address: appointment.address,
                        zip: appointment.zip ?? '',
                        budget: appointment.budget ?? '',
                        userId: appointment.userId ?? '',
                        locationLat: appointment.locationLat ?? '',
                        locationLng: appointment.locationLng ?? '',
                        vehicleIssues: JSON.stringify(appointment.vehicleIssues ?? []),
                        status: appointment.status,
                    },
                });
                return;
            }
            if (appointment.type === 'scheduled') {
                router.push({
                    pathname: '/request-assistance/scheduled-offers' as any,
                    params: { requestId: appointment.id },
                });
                return;
            }
            if (isTowingRequest(appointment)) {
                router.push({ pathname: '/request-assistance/towing-offers' as any, params: { requestId: appointment.id } });
                return;
            }
            if (isLocksmithRequest(appointment)) {
                router.push({ pathname: '/request-assistance/locksmith-offers' as any, params: { requestId: appointment.id } });
                return;
            }
            if (appointment.status === 'offered') {
                router.push({
                    pathname: '/request-assistance/mechanic-found' as any,
                    params: { requestId: appointment.id },
                });
                return;
            }
            router.push({
                pathname: '/request-assistance/searching' as any,
                params: { requestId: appointment.id, type: appointment.type },
            });
            return;
        }
        router.navigate(`/appointments/${appointment.id}`);
    };

    const whenLabel = (() => {
        // A finished job shows when it ended: for an immediate one `time` holds the ETA ("1 min"), not a date.
        // No `cancelledAt` exists, so a cancelled one falls back to `updatedAt`.
        if (isPast) {
            const finishedAt = appointment.completedAt ?? appointment.startedAt ?? appointment.acceptedAt ?? appointment.updatedAt;
            const label = formatLocalDateTime(finishedAt, i18n.language);
            if (label) return label;
        }
        if (isVideoCall) return videoCallBookedLabel(appointment, i18n.language) ?? t('requestDetail.videoCallNow');
        // An immediate request has no booked date and `time` holds the ETA ("2 min"): show the exact moment it was asked for instead.
        if (appointment.type !== 'scheduled') {
            const askedAt = formatLocalDateTime(appointment.createdAt ?? appointment.acceptedAt, i18n.language);
            if (askedAt) return askedAt;
        }
        if (appointment.date?.includes('T')) return formatLocalDateTime(appointment.date, i18n.language);
        const parts = [appointment.date, appointment.time].filter((v) => v && v !== 'Pending');
        return parts.length ? parts.join(' · ') : t('appointments.list.card.notAvailable');
    })();

    // The mechanic gets the area only (city / zip); the owner keeps their own address.
    const locationLabel = isMechanic
        ? (isRemoteAddress(appointment.address) ? localizedAddress(appointment.address, t) : coarseAddress(appointment.address, appointment.zip)) || t('appointments.list.card.notAvailable')
        : localizedAddress(appointment.address, t);

    // A finished or cancelled job leads with its date; an active one leads with the vehicle.
    const dateRow = { icon: Calendar, label: t(isPast ? 'appointments.list.card.rows.date' : 'appointments.list.card.rows.when'), value: whenLabel };
    // A finished call that had time added: say how much, right after its duration.
    const extraMinutes = useCallExtraMinutes(appointment.id, isVideoCall && state === 'completed' && appointment.source === 'appointment', appointment.extendedMinutes);
    const hasTranscript = useHasTranscript(appointment.id, isMechanic ? 'mechanic' : 'owner', isVideoCall && state === 'completed' && appointment.source === 'appointment', appointment.hasTranscript);
    const vehicleIds = useOwnerVehicleIds(user?.id, appointment.vehicleId, !isMechanic);
    // What the transcript's PDF says about the call (the row and the button of the card open the same sheet).
    const transcriptInfo = {
        ref: appointment.refCode ?? null,
        vehicle: appointment.car ? vehicleName(appointment.car) : null,
        callDate: whenLabel || null,
        durationMinutes: (appointment.durationMinutes ?? 0) + extraMinutes || null,
        selfName: [user?.name, user?.surname].filter(Boolean).join(' ') || null,
    };
    const conditionLabel = appointment.vehicleCondition ? t(`requestAssistance.vehicleInformation.condition.${appointment.vehicleCondition}`, { defaultValue: '' }) : '';
    // The technician's offer on hold: only what matters while waiting (vehicle, distance, price) and the clock.
    const compactOffer = isMechanic && state === 'offered' && !!appointment.offerExpiresAt;

    const rows = [
        ...(isPast ? [dateRow] : []),
        // A video call: how long it lasts, before the vehicle.
        ...(isVideoCall && appointment.durationMinutes
            ? [{ icon: Timer, label: t('appointments.list.card.rows.duration'), value: t('requestAssistance.when.durationValue', { count: appointment.durationMinutes }) }]
            : []),
        ...(isVideoCall && extraMinutes > 0
            ? [{ icon: Timer, label: t('appointments.list.card.rows.extendedTime'), value: t('appointments.list.card.extendedTimeValue', { count: extraMinutes }) }]
            : []),
        // The owner knows which vehicle it was by its plate and VIN too: they sit with the vehicle as small badges (like the dashboard's
        // vehicle card), not as rows of their own.
        vehicleIds.plate || vehicleIds.vin
            ? {
                icon: Car,
                label: t('appointments.list.card.rows.vehicle'),
                node: (
                    <View style={{ flex: 1 }}>
                        <Text className="font-outfit-bold" style={{ color: C.text, fontSize: 15, lineHeight: 20 }}>{appointment.car}</Text>
                        <VehicleIdsRow plate={vehicleIds.plate} vin={vehicleIds.vin} plateLabel={t('requestAssistance.selectVehicle.plate')} />
                    </View>
                ),
            }
            : { icon: Car, label: t('appointments.list.card.rows.vehicle'), value: vehicleName(appointment.car) },
        ...(isVideoCall || !conditionLabel ? [] : [{ icon: Gauge, label: t('appointments.list.card.rows.condition'), value: conditionLabel }]),
        ...(isVideoCall
            ? []
            : [
                { icon: MapPin, label: t('appointments.list.card.rows.location'), value: locationLabel },
                // The distance only helps the technician; to the owner it would be how far they are from their own address.
                ...(isMechanic ? [{
                    icon: Route,
                    label: t('appointments.list.card.rows.distance'),
                    value: distanceKm != null
                        ? t('appointments.list.card.distanceApprox', { miles: kmToMiles(distanceKm).toFixed(1) })
                        : t('appointments.list.card.notAvailable'),
                }] : []),
            ]),
        ...(isPast ? [] : [dateRow]),
        // The stars each side gave for this one job — the dashboard only shows the average.
        ...(state === 'completed' && appointment.source === 'appointment'
            ? ([
                ['ratingFromCustomer', appointment.reviewRating],
                ['ratingFromMechanic', appointment.clientRating],
            ] as const).map(([labelKey, stars]) => ({
                icon: Star,
                label: t(`appointments.list.card.rows.${labelKey}`),
                node: stars != null && stars > 0 ? (
                    <View className="flex-row items-center" style={{ gap: 6 }}>
                        <Stars rating={stars} size={13} />
                        <Text className="font-outfit-bold text-[13px]" style={{ color: C.text }}>{stars}/5</Text>
                    </View>
                ) : (
                    <Text className="font-outfit-semibold text-[13px]" style={{ color: C.muted }}>{t('appointments.list.card.notRated')}</Text>
                ),
            }))
            : []),
    ];

    const notCharged = state === 'canceled' || state === 'notCharged';
    const amountLabel = !isPast
        ? t('appointments.list.card.budgetLabel')
        : notCharged
            ? t('appointments.list.card.chargedLabel')
            // A finished job reads "Service value" for the provider (it is the value of the service, with the extras and a total under it when there are any).
            : t(isMechanic ? 'appointments.list.card.rows.serviceValue' : 'appointments.list.card.paidLabel');
    // No price yet (a request still waiting for a technician): say so instead of leaving the box empty.
    const hasPrice = !!appointment.budget && !/^\s*(\$?\s*0(\.0+)?|pending|-+)\s*$/i.test(appointment.budget);
    const amount = notCharged ? '$0' : hasPrice ? appointment.budget : t('appointments.list.card.pricePending');

    // The amount is one more item of the card's data, with its icon, like the vehicle or the place: the budget of a job in flight, what was paid
    // (or charged) for a finished or cancelled one.
    // A finished locksmith job lists the extras the owner approved (a new key, a programming…), each with its value, above what was earned or paid.
    const extras = useApprovedExtras(appointment.id, (isLocksmith || isTowingRequest(appointment)) && state === 'completed' && appointment.source === 'appointment');
    const extrasRow = extras.length
        ? [{
            icon: KeyRound,
            label: t('appointments.list.card.rows.extras'),
            node: (
                // The row's value slot shrinks to its content, so each extra is one text line, left-aligned like the other values: "$120.00 · New key".
                <View style={{ flex: 1, gap: 2 }} testID="card-extras">
                    {extras.map((x, i) => (
                        <Text key={`${x.label}-${i}`} className="font-outfit-bold" style={{ color: C.text, fontSize: 15, lineHeight: 20 }}>{`$${Number(x.price).toFixed(2)} · ${x.label}`}</Text>
                    ))}
                </View>
            ),
        }]
        : [];
    // With extras the amount stops being "Earned"/"Paid": it is the service value, then the extras, then a total of both.
    const budgetNumber = Number(String(appointment.budget ?? '').replace(/[^0-9.]/g, ''));
    const withExtras = extras.length > 0 && hasPrice && !notCharged && Number.isFinite(budgetNumber);
    const amountRows = withExtras
        ? [
            { icon: Wallet, label: t('appointments.list.card.rows.serviceValue'), value: amount },
            ...extrasRow,
            { icon: Wallet, label: t('appointments.list.card.rows.total'), value: `$${(budgetNumber + extrasSum(extras)).toFixed(2)}` },
        ]
        : [...extrasRow, { icon: Wallet, label: amountLabel, value: amount }];
    const allRows = [...rows, ...amountRows];
    const infoRows = compactOffer ? allRows.filter((r) => r.icon === Car || r.icon === Route || r.icon === Wallet) : allRows;

    // A tow still waiting for a provider opens its quotes: "View request", as on the dashboard card of the same request.
    const ctaLabel = state === 'offered' && !isMechanic
        ? t('appointments.list.card.viewOffer')
        : state === 'completed'
            ? t('appointments.list.card.viewReceipt')
            : state === 'pending' && !isMechanic && (isTowingRequest(appointment) || isLocksmith)
                ? t('dashboard.user.viewRequest')
                : t('appointments.list.card.viewDetails');

    // Past jobs: the chat button is greyed and blocked.
    const canMessage = appointment.source === 'appointment';
    const openChat = guardPress(() => router.push(`/chat/${appointment.id}`));

    // The offer summary is owner-only, and needs a mechanic on the request.
    const mechanic = useAppointmentMechanic(appointment.id, !isMechanic && !!appointment.mechanicId);
    // A tow or locksmith provider works through a company: its name goes under the person's.
    const company = useAppointmentCompany(appointment.id, !isMechanic && !!appointment.mechanicId && (isLocksmith || isTowingRequest(appointment)));

    // A finished job: its service report as a PDF, next to the receipt.
    const [makingPdf, setMakingPdf] = useState(false);
    const downloadReport = async () => {
        if (makingPdf) return;
        setMakingPdf(true);
        const fullName = [user?.name, user?.surname].filter(Boolean).join(' ') || null;
        const ok = await shareServiceReportPdf({
            appointment,
            role: isMechanic ? 'mechanic' : 'user',
            ownerName: isMechanic ? null : fullName,
            mechanicName: isMechanic ? fullName : mechanic?.displayName ?? null,
            t,
            lang: i18n.language,
        });
        setMakingPdf(false);
        if (!ok) appAlert(t('appointments.report.pdf.failed'));
    };

    return (
        <TouchableOpacity
            className="bg-white"
            style={{ borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.borderSoft }}
            onPress={guardPress(openDetail)}
            disabled={isCanceled}
            activeOpacity={0.7}
        >
            {/* Service type + issue */}
            <View className="flex-row items-center" style={{ gap: 12 }}>
                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: isPast ? C.pastTile : C.blueSoft }}>
                    <TypeIcon size={20} color={isPast ? C.muted : C.blue} />
                </View>
                <View className="flex-1" style={reserveRight ? { paddingRight: reserveRight } : undefined}>
                    <Text className="font-outfit-bold text-[12px] uppercase" style={{ color: C.muted, letterSpacing: 0.9 }}>
                        {t(typeBar.labelKey)}
                    </Text>
                    <Text className="font-outfit-bold text-[17px]" style={{ color: C.text, letterSpacing: -0.3 }} numberOfLines={2}>
                        {issueLabel || appointment.title || t(`appointments.list.card.title.${stateTextKey(state, isMechanic)}`)}
                    </Text>
                </View>
            </View>

            {!compactOffer ? (
                <>
            <View className="flex-row items-center mt-3" style={{ alignSelf: 'flex-start', gap: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 100, backgroundColor: status.bg }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.title }} />
                <Text className="font-outfit-bold text-[12px] uppercase" style={{ color: status.title, letterSpacing: 0.8 }}>
                    {quotesReceived > 0
                        ? t('appointments.list.card.status.quotesReceived', { count: quotesReceived })
                        // A tow is not waiting for a technician: it waits for a tow provider.
                        : state === 'pending' && !isMechanic && isTowingRequest(appointment)
                            ? t('appointments.list.card.status.pendingTowing')
                            : state === 'pending' && !isMechanic && isLocksmith
                                ? t('appointments.list.card.status.pendingLocksmith')
                            : t(`appointments.list.card.status.${stateTextKey(state, isMechanic)}`)}
                </Text>
            </View>
                </>
            ) : null}
            {isMechanic && state === 'offered' && appointment.offerExpiresAt ? <OfferHeldBanner expiresAt={appointment.offerExpiresAt} /> : null}

            {/* Fixed map of the zone, for the technician. The owner knows where their own vehicle is: the address row says it. */}
            {isMechanic && !isPast && !isVideoCall && !compactOffer && (
                <View className="mt-3">
                    {hasLocation ? (
                        <>
                            <FixedLocationMap
                                latitude={appointment.locationLat!}
                                longitude={appointment.locationLng!}
                                approximate={isMechanic}
                                seed={appointment.id}
                            />
                            {isMechanic && (
                                <Text className="font-outfit-medium text-[13px] mt-1.5" style={{ color: C.mutedLight }}>
                                    {t('appointments.list.card.approximateArea')}
                                </Text>
                            )}
                        </>
                    ) : (
                        <View className="items-center justify-center" style={{ height: 120, borderRadius: 14, backgroundColor: C.page, borderWidth: 1, borderColor: C.borderSoft }}>
                            <MapPin size={24} color={C.mutedLight} />
                            <Text className="font-outfit-regular text-[13px] mt-1" style={{ color: C.mutedLight }}>
                                {t('appointments.list.card.locationNotAvailable')}
                            </Text>
                        </View>
                    )}
                </View>
            )}

            {mechanic && (
                <View className="mt-3">
                    <TechnicianRow
                        mechanic={mechanic}
                        company={company}
                        label={t(isPast ? 'appointments.list.card.technician' : 'appointments.list.card.assignedTechnician')}
                        onMessage={canMessage ? openChat : undefined}
                        chatClosed={isPast || chatAvailability(appointment.status) === 'closed'}
                        messageLabel={t('appointments.list.card.message')}
                    />
                </View>
            )}

            <View className="mt-3">
                <InfoRows rows={infoRows} />
            </View>

            {/* A video call that was transcribed: the transcript, above the service report */}
            {hasTranscript ? (
                <TranscriptCard
                    variant="button"
                    appointmentId={appointment.id}
                    role={isMechanic ? 'mechanic' : 'owner'}
                    info={transcriptInfo}
                />
            ) : null}

            {/* A finished job: the service report as a PDF, above the receipt button */}
            {state === 'completed' && (
                <TouchableOpacity
                    className="mt-3 flex-row items-center justify-center"
                    activeOpacity={0.8}
                    onPress={guardPress(downloadReport)}
                    disabled={makingPdf}
                    accessibilityRole="button"
                    style={{ gap: 8, minHeight: 56, borderRadius: 14, backgroundColor: C.blueSoft, opacity: makingPdf ? 0.7 : 1 }}
                    testID={`appointment-report-pdf-${appointment.id}`}
                >
                    {makingPdf ? <ActivityIndicator color={C.blue} /> : <FileText size={18} color={C.blue} />}
                    <Text className="font-outfit-bold" style={{ fontSize: 16, color: C.blue }}>
                        {makingPdf ? t('appointments.report.pdf.preparing') : t('appointments.report.pdf.button')}
                    </Text>
                </TouchableOpacity>
            )}

            {/* A cancelled job has nothing to open. */}
            {!isCanceled && (
                // The same button as the rest of the app: full width, tall, radius 14, 16 px; the active one on the blue gradient with its glow.
                <TouchableOpacity
                    className={state === 'completed' ? 'mt-2' : 'mt-3'}
                    activeOpacity={0.85}
                    onPress={guardPress(openDetail)}
                    accessibilityRole="button"
                    style={isPast ? undefined : { borderRadius: 14, shadowColor: '#1E56E3', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 4 }}
                >
                    {isPast ? (
                        <View className="items-center justify-center" style={{ minHeight: 56, borderRadius: 14, backgroundColor: C.blueSoft }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 16, color: C.blue }}>{ctaLabel}</Text>
                        </View>
                    ) : (
                        <LinearGradient
                            colors={['#2B66F8', '#081E72']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}
                        >
                            <Text className="font-outfit-bold text-white" style={{ fontSize: 16 }}>{ctaLabel}</Text>
                        </LinearGradient>
                    )}
                </TouchableOpacity>
            )}

            {/* Footer: id + cancel, the same row everywhere */}
            {/* Once the service is finished (waiting for the customer, or disputed) there is nothing left to cancel: only the code. */}
            <RequestIdRow id={appointment.id} refCode={appointment.refCode} onCancel={!isPast && cancelKind ? guardPress(() => onCancel(appointment.id)) : undefined} cancelLabel={cancelKind === 'withdraw' ? t('appointments.list.card.withdrawOffer') : undefined} style={{ marginTop: 10 }} />
        </TouchableOpacity>
    );
}
