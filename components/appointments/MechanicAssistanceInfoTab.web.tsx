import { Ionicons } from '@expo/vector-icons';
import { formatRequestNotes } from '@/lib/scheduled/provider';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { DetailCard, DetailRow } from './DetailCard';
import { videoCallBookedLabel } from '@/lib/video/videoCallTime';
// Leaflet CSS is injected via link tag in component

interface MechanicAssistanceInfoTabProps {
    appointment: any;
    /** Sub-navbar split: `trip` = address and map; `vehicle` = car, issue, notes. Omitted = everything. */
    section?: 'trip' | 'vehicle';
    /** Native only: the video call's status / details split. */
    videoSection?: 'details';
}

const ClientSideMap = ({ appointment }: { appointment: any }) => {
    const { t } = useTranslation();
    const [LeafletComponents, setLeafletComponents] = useState<any>(null);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const L = require('leaflet');
            const { MapContainer, TileLayer, Marker, Popup } = require('react-leaflet');

            // Fix Leaflet icons
            if (!L.Icon.Default.prototype._getIconUrl_fixed) {
                delete L.Icon.Default.prototype._getIconUrl;
                L.Icon.Default.mergeOptions({
                    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
                    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
                    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
                });
                L.Icon.Default.prototype._getIconUrl_fixed = true;
            }

            setLeafletComponents({ MapContainer, TileLayer, Marker, Popup });
        }
    }, []);

    if (!appointment.locationLat || !appointment.locationLng) {
        return (
            <View className="flex-1 items-center justify-center h-full">
                <Ionicons name="map-outline" size={32} color="#9CA3AF" />
                <Text className="text-gray-500 font-outfit-regular mt-2">{t('appointments.list.card.locationNotAvailable')}</Text>
            </View>
        );
    }

    if (!LeafletComponents) return null;

    const { MapContainer, TileLayer, Marker, Popup } = LeafletComponents;

    return (
        <>
            <link
                rel="stylesheet"
                href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
                integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
                crossOrigin=""
            />
            <MapContainer
                center={[appointment.locationLat, appointment.locationLng]}
                zoom={15}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[appointment.locationLat, appointment.locationLng]}>
                    <Popup>
                        {appointment.address}
                    </Popup>
                </Marker>
            </MapContainer>
        </>
    );
};

export function MechanicAssistanceInfoTab({ appointment, section }: MechanicAssistanceInfoTabProps) {
    const { t, i18n } = useTranslation();
    // A video call is remote: no address or map, just when it is booked for.
    const isVideoCall = (appointment?.assistanceType ?? appointment?.type) === 'videocall';
    const issueValue = appointment.vehicleIssues?.length
        ? appointment.vehicleIssues.map((i: { name: string }) => i.name).join(', ')
        : '—';
    const showTrip = section !== 'vehicle';
    const showVehicle = section !== 'trip';

    return (
        <View className="gap-3.5">
            {!showTrip ? null : isVideoCall ? (
                <DetailCard>
                    <DetailRow icon="videocam-outline" label={t('appointments.ownerAccepted.rows.service')} value={t('appointments.detail.types.videocall')} />
                    <DetailRow icon="calendar-outline" label={t('appointments.videoCall.scheduledFor')} value={videoCallBookedLabel(appointment, i18n.language) ?? t('requestDetail.videoCallNow')} />
                    <DetailRow icon="cash-outline" label={t('appointments.ownerAccepted.rows.serviceValue')} value={appointment.budget ? `$${appointment.budget.replace(/^\$/, '')}` : '—'} last />
                </DetailCard>
            ) : (
                <>
                    {/* Trip logistics — grouped with the map right below */}
                    <DetailCard>
                        <DetailRow icon="location-outline" label={t('appointments.detail.info.address')} value={appointment.address} last />
                    </DetailCard>

                    {/* React Leaflet Map for Web */}
                    <View style={{ height: 200, width: '100%', borderRadius: 18, overflow: 'hidden', backgroundColor: '#E5E7EB' }}>
                        <ClientSideMap appointment={appointment} />
                    </View>
                </>
            )}

            {/* Vehicle details */}
            {showVehicle && (
            <DetailCard>
                <DetailRow icon="car-outline" label={t('appointments.detail.info.car')} value={appointment.car} />
                <DetailRow icon="construct-outline" label={t('appointments.detail.info.carIssue')} value={issueValue} />
                <DetailRow
                    icon="document-text-outline"
                    label={t('appointments.detail.info.notes')}
                    value={formatRequestNotes(appointment.notes) || t('appointments.detail.info.noNotes')}
                    last
                />
            </DetailCard>
            )}
        </View>
    );
}
