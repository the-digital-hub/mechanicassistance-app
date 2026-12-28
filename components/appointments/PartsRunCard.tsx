import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { OwnerRouteMap } from '@/components/appointments/owner/OwnerRouteMap';
import { OS } from '@/components/on-site/ui';
import { useSocket } from '@/context/SocketContext';
import { PartsRequest, partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { PARTS_APPROVAL_LIVE } from '@/lib/parts';
import { TYPE } from '@/lib/ui/type';

/**
 * Owner side while the technician is out buying the approved parts: the status ("is getting your parts"), the store, and a map with the
 * store pin and the technician's last known position. Renders nothing before they head out, or once they are back.
 * Contract: docs/backend-parts-approval-request.md (depart / return, `mechanicLocation`).
 */
export function PartsRunCard({ appointmentId, enabled, mechanicName, live: liveOverride }: { appointmentId: string; enabled: boolean; mechanicName?: string | null; /** Tests only. */ live?: boolean }) {
    const { t } = useTranslation();
    const k = 'appointments.partsRun';
    const { lastMessage } = useSocket();
    const live = (liveOverride ?? PARTS_APPROVAL_LIVE) && enabled;
    const [request, setRequest] = React.useState<PartsRequest | null>(null);

    const load = React.useCallback(async () => {
        if (!live) return;
        try { setRequest(await partsRequestDAO.getCurrent(appointmentId)); } catch { /* keep what is on screen */ }
    }, [live, appointmentId]);

    useFocusEffect(React.useCallback(() => { void load(); }, [load]));
    React.useEffect(() => {
        if (lastMessage?.type === 'parts_request_update' && lastMessage.payload?.appointmentId === appointmentId) void load();
    }, [lastMessage, appointmentId, load]);

    const out = !!request && request.status === 'approved' && !!request.departedAt && !request.returnedAt;
    // While they are out the position moves: ask again every 15 seconds.
    React.useEffect(() => {
        if (!live || !out) return;
        const timer = setInterval(() => { void load(); }, 15000);
        return () => clearInterval(timer);
    }, [live, out, load]);

    // Extras (a locksmith's new keys…) have no store: there is no run to follow.
    if (!out || !request || !request.store) return null;
    const { store } = request;
    return (
        <View testID="parts-run-card" style={{ borderRadius: 16, backgroundColor: '#fff', padding: 16, gap: 10, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
            <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: OS.blueSoft }}>
                <Ionicons name="storefront" size={14} color={OS.blue} />
                <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: OS.blue }}>{t(`${k}.badge`)}</Text>
            </View>
            <Text className="font-outfit-bold text-base" style={{ color: OS.text }}>{t(`${k}.title`, { name: mechanicName || t(`${k}.theTechnician`) })}</Text>
            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.sub`)}</Text>
            <OwnerRouteMap
                destination={{ latitude: store.latitude, longitude: store.longitude }}
                mechanic={request.mechanicLocation ? { latitude: request.mechanicLocation.latitude, longitude: request.mechanicLocation.longitude } : null}
                polyline={null}
                height={200}
            />
            <View>
                <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{store.name}</Text>
                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{store.address}</Text>
            </View>
        </View>
    );
}
