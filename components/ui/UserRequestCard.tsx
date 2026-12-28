import { LinearGradient } from 'expo-linear-gradient';
import { CircleDot, Calendar, Car, ClipboardList, Clock, KeyRound, MapPin, ShieldCheck, Store } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import type { AppointmentStatus } from '@/context/AppointmentsContext';
import type { AssistanceType } from '@/lib/dao/interfaces';
import { useCountdown } from '@/hooks/useCountdown';
import { useOpenOfferCount } from '@/hooks/useOpenOfferCount';
import { formatLocalDateTime, videoCallBookedLabel } from '@/lib/video/videoCallTime';
import { parseRequestNotes } from '@/lib/scheduled/provider';
import { RequestIdRow } from '@/components/ui/RequestIdRow';

interface UserRequestCardProps {
    id: string;
    /** Short reference, e.g. `AS-4H8TX2`. */
    refCode?: string;
    type?: AssistanceType;
    assistanceType?: string;
    title: string;
    car?: string;
    address?: string;
    /** The request's notes: a scheduled one says there whether it is done at the owner's place or in a shop. */
    notes?: string;
    status: AppointmentStatus;
    /** While `offered`: when the hold on the technician's offer ends (ISO). The time left shows on the card. */
    offerExpiresAt?: string | null;
    /** A scheduled request: when the window to receive offers ends (ISO). Past it, the card no longer says it is searching. */
    offersCloseAt?: string | null;
    /** Video calls: the booked time (ISO), or `startNow` for one asked for right away. Its card says when instead of a place. */
    date?: string | null;
    startNow?: boolean;
    startedAt?: string | null;
    onPress: () => void;
    /** Only rendered while the request can still be called off (pending/offered). */
    onCancel?: () => void;
}

/**
 * The user's own assistance request, as seen on their dashboard. Read-only plus
 * "view"/"cancel" — accepting is the mechanic's action and lives in AssistanceCard.
 */
export function UserRequestCard({
    id,
    refCode,
    type,
    assistanceType,
    title,
    car,
    address,
    notes,
    status,
    offerExpiresAt,
    offersCloseAt,
    date,
    startNow,
    startedAt,
    onPress,
    onCancel,
}: UserRequestCardProps) {
    const { t, i18n } = useTranslation();
    const heldUntil = useMemo(() => {
        const ms = status === 'offered' && offerExpiresAt ? new Date(offerExpiresAt).getTime() : NaN;
        return Number.isFinite(ms) ? ms : null;
    }, [status, offerExpiresAt]);
    const heldLeft = useCountdown(heldUntil);
    const heldTime = `${Math.floor(heldLeft / 60)}:${String(heldLeft % 60).padStart(2, '0')}`;

    const waitingForQuotes = type === 'scheduled' && status === 'pending' && !(offersCloseAt && Date.parse(offersCloseAt) <= Date.now());
    const quotesReceived = useOpenOfferCount(id, waitingForQuotes);
    const inShop = type === 'scheduled' && parseRequestNotes(notes).mode === 'workshop';
    const radiusMatch = inShop ? notes?.match(/within (\d+) mile/)?.[1] : undefined;
    const shopRadius = radiusMatch ? parseInt(radiusMatch, 10) : null;
    const isWitness = assistanceType === 'witness' || type === 'witness';
    const isTowing = assistanceType === 'towing' || type === 'towing';
    const isLocksmith = assistanceType === 'locksmith' || type === 'locksmith';
    const canCancel = !!onCancel && (status === 'pending' || status === 'offered');

    const getTypeTitle = () => {
        if (isWitness) return t('assistanceCard.headerAccident');
        // Same label as the Appointments card, so the same tow reads the same on both.
        if (isTowing) return t('appointments.list.card.type.towing');
        if (isLocksmith) return t('appointments.list.card.type.locksmith');
        if (assistanceType === 'tires') return t('appointments.list.card.type.tires');
        switch (type) {
            case 'immediate': return t('assistanceCard.headerImmediate');
            case 'scheduled': return t('assistanceCard.headerScheduled');
            case 'videocall': return t('assistanceCard.headerVideoCall');
            default: return t('assistanceCard.headerDefault');
        }
    };

    const getTypeIcon = () => {
        if (isWitness) return <ShieldCheck size={20} color="#1E56E3" />;
        if (isTowing) return <TowTruckIcon size={20} color="#1E56E3" />;
        if (isLocksmith) return <KeyRound size={20} color="#1E56E3" />;
        if (assistanceType === 'tires') return <CircleDot size={20} color="#1E56E3" />;
        switch (type) {
            case 'scheduled': return <ClipboardList size={20} color="#1E56E3" />;
            default: return <Clock size={20} color="#1E56E3" />;
        }
    };

    const getStatusBadge = () => {
        switch (status) {
            case 'offered':
                return {
                    label: t('dashboard.user.requestStatus.offered'),
                    detail: t('dashboard.user.requestStatusDetail.offered'),
                    bg: '#EAF1FF', color: '#1E56E3', dot: '#1E56E3',
                };
            case 'accepted':
                return {
                    label: t('dashboard.user.requestStatus.accepted'),
                    detail: t(inShop ? 'dashboard.user.requestStatusDetail.acceptedShop' : 'dashboard.user.requestStatusDetail.accepted'),
                    bg: '#E7F8F1', color: '#0E8A5F', dot: '#10B981',
                };
            case 'started':
            case 'in_progress':
                return {
                    label: t('dashboard.user.requestStatus.started'),
                    detail: t('dashboard.user.requestStatusDetail.started'),
                    bg: '#E7F8F1', color: '#0E8A5F', dot: '#10B981',
                };
            case 'awaiting_confirmation':
                return {
                    label: t('dashboard.user.requestStatus.awaitingConfirmation'),
                    detail: t('dashboard.user.requestStatusDetail.awaitingConfirmation'),
                    bg: '#FFF4E8', color: '#EA580C', dot: '#F59E0B',
                };
            case 'disputed':
                return {
                    label: t('dashboard.user.requestStatus.disputed'),
                    detail: t('dashboard.user.requestStatusDetail.disputed'),
                    bg: '#FBEDED', color: '#C53030', dot: '#CF6B6B',
                };
            default:
                // A scheduled request whose window to receive offers is over is waiting for the owner, not searching.
                if (type === 'scheduled' && status === 'pending') {
                    if (offersCloseAt && Date.parse(offersCloseAt) <= Date.now()) {
                        return {
                            label: t('dashboard.user.requestStatus.windowClosed'),
                            detail: t('dashboard.user.requestStatusDetail.windowClosed'),
                            bg: '#FFF4E8', color: '#EA580C', dot: '#F59E0B',
                        };
                    }
                    // While the window is open a scheduled request is not "searching for a technician" (that is the immediate one): it waits for quotes.
                    if (quotesReceived > 0) {
                        return {
                            label: t('dashboard.user.requestStatus.quotesReceived', { count: quotesReceived }),
                            detail: t('dashboard.user.requestStatusDetail.quotesReceived'),
                            bg: '#E7F6EE', color: '#15803D', dot: '#22A35A',
                        };
                    }
                    return {
                        label: t('dashboard.user.requestStatus.waitingQuotes'),
                        detail: t('dashboard.user.requestStatusDetail.waitingQuotes'),
                        bg: '#EAF1FF', color: '#1E56E3', dot: '#1E56E3',
                    };
                }
                // A tow is not looking for a technician: it waits for a tow provider. Same pill and words as the Appointments card, and the pill
                // already says it, so there is no second line.
                if (isTowing || isLocksmith) {
                    return {
                        label: t(isTowing ? 'appointments.list.card.status.pendingTowing' : 'appointments.list.card.status.pendingLocksmith'),
                        detail: '',
                        bg: '#EAF1FF', color: '#1E56E3', dot: '#1E56E3',
                    };
                }
                return {
                    label: t('dashboard.user.requestStatus.pending'),
                    detail: t('dashboard.user.requestStatusDetail.pending'),
                    bg: '#FEF3C7', color: '#B45309', dot: '#F59E0B',
                };
        }
    };

    const badge = getStatusBadge();

    const videoBooked = type === 'videocall' ? videoCallBookedLabel({ date, startNow, startedAt }, i18n.language) : null;
    const infoRows = [
        car ? { key: 'vehicle', Icon: Car, label: t('dashboard.user.requestVehicleLabel'), value: car } : null,
        // In-shop scheduled work has no "my location": it says the modality (and how far the owner will go) instead.
        inShop
            ? { key: 'modality', Icon: Store, label: t('scheduledOffers.hub.modality'), value: shopRadius !== null ? t('scheduledOffers.hub.modeShopWithin', { count: shopRadius }) : t('scheduledOffers.hub.modeShop') }
            : type === 'videocall'
                // A video call has no place ("Remote Video Call" says nothing): it says when it is.
                ? { key: 'when', Icon: Calendar, label: videoBooked && !startNow ? t('appointments.videoCall.scheduledFor') : t('requestDetail.videoCallWhen').charAt(0) + t('requestDetail.videoCallWhen').slice(1).toLowerCase(), value: videoBooked ?? t('requestDetail.videoCallNow') }
                : address ? { key: 'location', Icon: MapPin, label: t('dashboard.user.requestLocationLabel'), value: address } : null,
        // A scheduled request still taking quotes says when the window closes (a quote that came in can still be picked until then).
        waitingForQuotes && offersCloseAt
            ? { key: 'closes', Icon: Clock, label: t('dashboard.user.requestWindowLabel'), value: formatLocalDateTime(offersCloseAt, i18n.language) }
            : null,
    ].filter((row): row is NonNullable<typeof row> => row !== null);

    return (
        <View
            className="bg-white"
            style={{
                borderRadius: 20,
                padding: 16,
                marginBottom: 20,
                borderWidth: 1,
                borderColor: '#EEF2FA',
                shadowColor: '#0E2F8A',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.06,
                shadowRadius: 14,
                elevation: 3,
            }}
        >
            {/* Type + status */}
            <View className="flex-row items-center">
                <View
                    className="justify-center items-center mr-3"
                    style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}
                >
                    {getTypeIcon()}
                </View>
                <View className="flex-1 justify-center">
                    {title?.trim() ? (
                        <>
                            <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1, color: '#6B7490' }}>
                                {getTypeTitle().toUpperCase()}
                            </Text>
                            <Text
                                className="font-outfit-bold"
                                style={{ fontSize: 15, lineHeight: 19, letterSpacing: -0.2, color: '#0B1530', marginTop: 1 }}
                                numberOfLines={2}
                            >
                                {title}
                            </Text>
                        </>
                    ) : (
                        // No issue title (older requests): the type is the title, centred on the icon.
                        <Text
                            className="font-outfit-bold"
                            style={{ fontSize: 18, letterSpacing: -0.3, color: '#0B1530' }}
                            numberOfLines={1}
                        >
                            {getTypeTitle()}
                        </Text>
                    )}
                </View>
            </View>

            {/* Status: a pill with the state, and its explanation as plain text under it (no box inside the card). */}
            <View style={{ marginTop: 14, gap: 6 }}>
                <View className="flex-row items-center" style={{ alignSelf: 'flex-start', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: badge.bg }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: badge.dot }} />
                    <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: badge.color }}>
                        {badge.label.toUpperCase()}
                    </Text>
                </View>
                {badge.detail ? (
                    <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#4A5470' }}>
                        {badge.detail}
                    </Text>
                ) : null}
            </View>

            {/* The offer is held only for a while: the time left stays visible here when the person comes back from elsewhere. */}
            {heldUntil !== null && heldLeft > 0 ? (
                <View className="flex-row items-center" style={{ marginTop: 10, gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FEF4E2' }} testID="offer-held-banner">
                    <Clock size={18} color="#F08A1C" />
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#8A5A12' }}>{t('requestAssistance.mechanicFound.heldFor', { time: heldTime })}</Text>
                        <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: '#8A5A12' }}>{t('dashboard.user.offerHeldHint')}</Text>
                    </View>
                </View>
            ) : null}

            {/* Info rows: straight on the card, a hairline above and between them (no bordered box inside the card). */}
            {infoRows.length > 0 && (
                <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2FA' }}>
                    {infoRows.map(({ key, Icon, label, value }, index) => (
                        <View
                            key={key}
                            className="flex-row items-center"
                            style={{
                                paddingVertical: 11,
                                borderBottomWidth: index < infoRows.length - 1 ? 1 : 0,
                                borderBottomColor: '#EEF2FA',
                            }}
                        >
                            <View
                                className="justify-center items-center"
                                style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#EAF1FF', marginRight: 12 }}
                            >
                                <Icon size={17} color="#1E56E3" />
                            </View>
                            {/* One column: the label above, the value under it in full width, so a long address never squeezes or cuts. */}
                            <View className="flex-1">
                                <Text className="font-outfit-medium" style={{ fontSize: 13, lineHeight: 17, color: '#6B7490' }}>
                                    {label}
                                </Text>
                                <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: '#0B1530', marginTop: 1 }}>
                                    {value}
                                </Text>
                            </View>
                        </View>
                    ))}
                </View>
            )}

            {/* Actions */}
            <View className="flex-row gap-3" style={{ marginTop: infoRows.length > 0 ? 6 : 14 }}>
                <TouchableOpacity
                    onPress={onPress}
                    activeOpacity={0.85}
                    style={{
                        flex: 1,
                        borderRadius: 14,
                        backgroundColor: '#1E56E3',
                        shadowColor: '#1E56E3',
                        shadowOffset: { width: 0, height: 6 },
                        shadowOpacity: 0.3,
                        shadowRadius: 10,
                        elevation: 4,
                    }}
                >
                    <LinearGradient
                        colors={['#2B66F8', '#081E72']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{
                            borderRadius: 14,
                            paddingVertical: 14,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <Text className="text-white font-outfit-bold text-center" style={{ fontSize: 15 }}>
                            {t('dashboard.user.viewRequest')}
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>

            <RequestIdRow id={id} refCode={refCode} onCancel={canCancel ? onCancel : undefined} style={{ marginTop: 12 }} />
        </View>
    );
}
