import * as Location from 'expo-location';
import { NoteRows, requiredServicesOf } from './NotesValue';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { DetailCard, DetailRow } from './DetailCard';
import { OwnerRouteMap } from './owner/OwnerRouteMap';
import { formatEtaTime, useAppointmentEta } from '@/hooks/useAppointmentEta';
import { openDirections } from '@/lib/maps/directions';
import { VideoCallZoneNote } from '@/components/video/VideoCallZoneNote';
import { videoCallBookedLabel } from '@/lib/video/videoCallTime';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { approximateArea, coarseAddress } from '@/lib/maps/approximateLocation';
import { haversineDistanceKm, kmToMiles } from '@/lib/utils';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { locksmithDetailsOf } from '@/lib/locksmith/request';
import type { LocksmithDetails } from '@/lib/dao/interfaces';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';

interface MechanicAssistanceInfoTabProps {
    appointment: any;
    /** Sub-navbar split: `trip` = arrival, ETA, address and map; `vehicle` = car, issue, notes. Omitted = everything. */
    section?: 'trip' | 'vehicle';
    /** Video call, Details tab: what the client described (car, issue, notes). Omitted = the whole request in one card. */
    videoSection?: 'details';
}

export function MechanicAssistanceInfoTab({ appointment, section, videoSection }: MechanicAssistanceInfoTabProps) {
    const { t, i18n } = useTranslation();
    // A video call is remote: no GPS, map, route or ETA.
    const isVideoCall = (appointment?.assistanceType ?? appointment?.type) === 'videocall';
    // Once the technician is on site, or the job is over, there is no trip left to follow: the arrival and the route are history.
    const onSite = appointment?.status === 'started' || appointment?.status === 'in_progress';
    const jobOver = ['awaiting_confirmation', 'completed', 'disputed', 'cancelled', 'canceled'].includes(appointment?.status ?? '');
    const tripLive = !onSite && !jobOver;
    const [mechanicCoords, setMechanicCoords] = React.useState<{ latitude: number; longitude: number } | null>(null);

    // Request location coords are the client's chosen point (default address or
    // the spot they dropped on the map) — always the destination reference.
    const requestCoords =
        appointment?.locationLat != null && appointment?.locationLng != null
            ? { latitude: appointment.locationLat, longitude: appointment.locationLng }
            : null;

    // The Details tab says where the job is and how far: the area only, and the distance to that area, never to the exact point
    // (an exact distance from a known position would give the address back).
    const [areaDistanceKm, setAreaDistanceKm] = React.useState<number | null>(null);
    React.useEffect(() => {
        if (isVideoCall || section === 'trip' || !requestCoords) return;
        const area = approximateArea(requestCoords.latitude, requestCoords.longitude, appointment.id);
        let cancelled = false;
        // The last known position is often missing (the simulator, a phone that has not asked for a fix yet): ask for the permission and take a fix.
        Location.requestForegroundPermissionsAsync()
            .then(({ status }) => (status === 'granted' ? getCurrentPositionOrNull() : null))
            .then((pos) => {
                if (!cancelled && pos) setAreaDistanceKm(haversineDistanceKm(pos.coords.latitude, pos.coords.longitude, area.latitude, area.longitude));
            })
            .catch(() => { /* no permission: the distance stays unknown */ });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isVideoCall, section, appointment?.id, appointment?.locationLat, appointment?.locationLng]);
    const areaLabel = !isVideoCall && appointment?.address ? coarseAddress(appointment.address, appointment.zip) : '';

    // A locksmith request has no "car issue": what it carries is what happened (the situation). The appointment row may not bring it, the request does.
    const isLocksmith = (appointment?.assistanceType ?? appointment?.type) === 'locksmith';
    const [lockDetails, setLockDetails] = React.useState<LocksmithDetails | null>(() => locksmithDetailsOf(appointment));
    React.useEffect(() => {
        if (!isLocksmith || !appointment?.id) return;
        const known = locksmithDetailsOf(appointment);
        if (known) { setLockDetails(known); return; }
        let cancelled = false;
        assistanceDAO.getById(appointment.id)
            .then((req) => { if (!cancelled) setLockDetails(locksmithDetailsOf(req)); })
            .catch(() => { /* the row stays on its dash */ });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLocksmith, appointment?.id, appointment?.locksmithDetails]);

    // Live ETA / arrival hour (shared with the client via the same hook).
    const { minutesAway, distanceKm: routeDistanceKm, etaTime, loading: etaLoading, polyline } = useAppointmentEta(
        isVideoCall ? undefined : appointment?.id,
        isVideoCall ? undefined : appointment?.status,
    );

    // Track mechanic's live position — watch continuously so the marker moves as they drive.
    // Local marker only: sharing it with the owner is MechanicLocationBroadcaster's job.
    React.useEffect(() => {
        if (isVideoCall || !tripLive) return;
        let sub: Location.LocationSubscription | null = null;
        let cancelled = false;
        (async () => {
            try {
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') return;
                if (cancelled) return;
                sub = await Location.watchPositionAsync(
                    { timeInterval: 4_000, distanceInterval: 5 },
                    (loc) => {
                        if (cancelled) return;
                        const { latitude, longitude } = loc.coords;
                        setMechanicCoords({ latitude, longitude });
                    },
                );
            } catch {
                // no-op: mechanic marker simply won't render
            }
        })();
        return () => {
            cancelled = true;
            sub?.remove();
        };
    }, [isVideoCall, tripLive]);

    const arrivalValue = etaLoading
        ? t('appointments.detail.info.calculating')
        : minutesAway !== null
            ? t('appointments.detail.info.minAway', { minutes: minutesAway })
            : t('appointments.detail.info.onTheWay');
    const etaValue = etaTime ? formatEtaTime(etaTime) : etaLoading ? '—' : t('appointments.detail.info.pending');
    // A scheduled request carries no "car issue": what it asks for is the list of services, which come inside its notes.
    const requiredServices = appointment.vehicleIssues?.length ? '' : requiredServicesOf(appointment.notes);
    const lockSituation = lockDetails ? t(`locksmith.situation.options.${lockDetails.situation}.title`, { defaultValue: '' }) : '';
    const issueValue = appointment.vehicleIssues?.length
        ? appointment.vehicleIssues.map((i: { name: string }) => i.name).join(', ')
        : lockSituation || requiredServices || '—';
    const issueLabel = isLocksmith
        ? t('locksmithDashboard.list.situation')
        : requiredServices ? t('appointments.detail.info.requiredServices') : t('appointments.detail.info.carIssue');
    // How drivable the vehicle is (nothing when the request does not carry it).
    const conditionValue = appointment.vehicleCondition
        ? t(`requestAssistance.vehicleInformation.condition.${appointment.vehicleCondition}`, { defaultValue: '' })
        : '';

    if (isVideoCall) {
        // A call asked for "now" (or with no date on the row) reads "Now".
        const scheduled = videoCallBookedLabel(appointment, i18n.language) ?? t('requestDetail.videoCallNow');
        if (videoSection === 'details') {
            return (
                <View className="gap-3.5">
                    <DetailCard>
                        {!!appointment.durationMinutes && (
                            <DetailRow icon="timer-outline" label={t('appointments.ownerAccepted.rows.duration')} value={t('requestAssistance.when.durationValue', { count: appointment.durationMinutes })} />
                        )}
                        <DetailRow icon="calendar-outline" label={t('appointments.videoCall.scheduledFor')} value={scheduled} />
                        <DetailRow icon="car-outline" label={t('appointments.detail.info.car')} value={appointment.car} />
                        <DetailRow icon="construct-outline" label={issueLabel} value={issueValue} />
                        <NoteRows notes={appointment.notes} last />
                    </DetailCard>
                    <VideoCallZoneNote call={appointment} />
                </View>
            );
        }
        return (
            <View className="gap-3.5">
                <DetailCard>
                    <DetailRow icon="videocam-outline" label={t('appointments.ownerAccepted.rows.service')} value={t('appointments.detail.types.videocall')} />
                    {!!appointment.durationMinutes && (
                        <DetailRow icon="timer-outline" label={t('appointments.ownerAccepted.rows.duration')} value={t('requestAssistance.when.durationValue', { count: appointment.durationMinutes })} />
                    )}
                    <DetailRow icon="calendar-outline" label={t('appointments.videoCall.scheduledFor')} value={scheduled} />
                    <DetailRow icon="car-outline" label={t('appointments.detail.info.car')} value={appointment.car} />
                    <DetailRow icon="construct-outline" label={issueLabel} value={issueValue} />
                    <NoteRows notes={appointment.notes} />
                    <DetailRow
                        icon="cash-outline"
                        label={t('appointments.ownerAccepted.rows.serviceValue')}
                        value={appointment.budget ? `$${appointment.budget.replace(/^\$/, '')}` : '—'}
                        last
                    />
                </DetailCard>
                <VideoCallZoneNote call={appointment} />
            </View>
        );
    }

    const whenLabel = (iso: string) => new Date(iso).toLocaleString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const showTrip = section !== 'vehicle';
    const showVehicle = section !== 'trip';

    return (
        <View className="gap-3.5">
            {showTrip && (
                <>
                    {/* Trip logistics — grouped with the map right below. Once the technician is there (or the job is over): when they arrived and finished. */}
                    <DetailCard>
                        {tripLive ? (
                            <>
                                <DetailRow icon="time-outline" label={t('appointments.detail.info.arrivalTime')} value={arrivalValue} />
                                <DetailRow icon="calendar-outline" label={t('appointments.detail.info.estimatedArrival')} value={etaValue} />
                            </>
                        ) : (
                            <>
                                {appointment.startedAt ? <DetailRow icon="log-in-outline" label={t('appointments.detail.info.arrived')} value={whenLabel(appointment.startedAt)} /> : null}
                                {jobOver && appointment.completedAt ? <DetailRow icon="checkmark-done-outline" label={t('appointments.detail.info.finished')} value={whenLabel(appointment.completedAt)} /> : null}
                            </>
                        )}
                        <DetailRow
                            icon="location-outline"
                            label={t('appointments.detail.info.address')}
                            value={localizedAddress(appointment.address, t)}
                            last
                            action={jobOver ? undefined : {
                                label: t('appointments.detail.info.viewInMaps'),
                                icon: 'navigate-outline',
                                onPress: () => void openDirections(
                                    { address: appointment.address, lat: appointment.locationLat, lng: appointment.locationLng },
                                    t('appointments.detail.info.mapsFailed'),
                                ),
                            }}
                        />
                    </DetailCard>

                    {/* Route map — client pin, own GPS dot, road route; tap for full screen. Only while the trip is live. */}
                    {tripLive ? <OwnerRouteMap destination={requestCoords} mechanic={mechanicCoords} polyline={polyline} height={220} showOpenInMaps={false} /> : null}
                </>
            )}

            {showVehicle && (
                <DetailCard>
                    <DetailRow icon="car-outline" label={t('appointments.detail.info.car')} value={appointment.car} />
                    {!!conditionValue && <DetailRow icon="speedometer-outline" label={t('appointments.list.card.rows.condition')} value={conditionValue} />}
                    <DetailRow icon="construct-outline" label={issueLabel} value={issueValue} />
                    {section === 'vehicle' && !isVideoCall && areaLabel ? (
                        <DetailRow icon="location-outline" label={t('appointments.list.card.rows.location')} value={areaLabel} />
                    ) : null}
                    {section === 'vehicle' && !isVideoCall && requestCoords ? (
                        <DetailRow
                            icon="git-compare-outline"
                            label={t('appointments.list.card.rows.distance')}
                            // The phone's own fix to the area first; without one (no permission, no signal) the route distance the backend worked out
                            // for the arrival time. The job is accepted by now, so its address is already on the Status tab: nothing is given away.
                            value={(areaDistanceKm ?? routeDistanceKm) != null
                                ? t('appointments.list.card.distanceApprox', { miles: kmToMiles((areaDistanceKm ?? routeDistanceKm) as number).toFixed(1) })
                                : t('appointments.list.card.notAvailable')}
                        />
                    ) : null}
                    <NoteRows notes={appointment.notes} last />
                </DetailCard>
            )}
        </View>
    );
}
