import React from 'react';
import { useSocket } from '@/context/SocketContext';
import { apiClient } from '@/lib/api/apiClient';

export interface AppointmentEta {
    minutesAway: number | null;
    distanceKm: number | null;
    etaTime: string | null;
    loading: boolean;
    mechanicCoords: { latitude: number; longitude: number } | null;
    polyline: string | null;
}

/**
 * Fetches and live-tracks the mechanic's ETA for an appointment.
 *
 * - On mount (status accepted/started) it pulls `/api/appointments/:id/eta`,
 *   which returns the persisted ETA if no live mechanic position has arrived
 *   yet, or a freshly computed one otherwise.
 * - It then listens for `eta_update` WebSocket events (emitted to BOTH the
 *   client and the mechanic) and refreshes as the mechanic moves.
 *
 * Used by both the owner's OwnerEtaCard (client) and MechanicAssistanceInfoTab (mechanic)
 * so the two roles show the same arrival time and arrival hour.
 *
 * `delivering`: a tow that left for the destination with the vehicle on board. The appointment is `in_progress` then, which is not
 * followed otherwise; the server computes the route and the time to the destination from that moment (MA-725).
 */
export function useAppointmentEta(
    appointmentId: string | undefined,
    status: string | undefined,
    delivering = false,
): AppointmentEta {
    const { socket } = useSocket();

    const [eta, setEta] = React.useState<{
        minutesAway: number | null;
        distanceKm: number | null;
        etaTime: string | null;
        mechanicCoords: { latitude: number; longitude: number } | null;
        polyline: string | null;
    }>({ minutesAway: null, distanceKm: null, etaTime: null, mechanicCoords: null, polyline: null });
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        if (!appointmentId) return;
        if (status !== 'started' && status !== 'accepted' && !delivering) {
            setLoading(false);
            return;
        }
        // The route to the pickup is not the route to the destination: forget it until the new one arrives.
        if (delivering) setEta({ minutesAway: null, distanceKm: null, etaTime: null, mechanicCoords: null, polyline: null });

        apiClient
            .get(`/api/appointments/${appointmentId}/eta`)
            .then((data: any) => {
                if (data?.available) {
                    setEta({
                        minutesAway: data.minutesAway ?? null,
                        distanceKm: data.distanceKm ?? null,
                        etaTime: data.etaTime ?? null,
                        mechanicCoords:
                            data.mechanicLat != null && data.mechanicLng != null
                                ? { latitude: data.mechanicLat, longitude: data.mechanicLng }
                                : null,
                        polyline: data.polyline ?? null,
                    });
                }
            })
            .catch(() => {/* silent fail */})
            .finally(() => setLoading(false));
    }, [appointmentId, status, delivering]);

    React.useEffect(() => {
        if (!socket || !appointmentId) return;

        const handler = (payload: any) => {
            if (payload?.appointmentId !== appointmentId) return;
            setEta({
                minutesAway: payload.minutesAway ?? null,
                distanceKm: payload.distanceKm ?? null,
                etaTime: payload.etaTime ?? null,
                mechanicCoords:
                    payload.mechanicLat != null && payload.mechanicLng != null
                        ? { latitude: payload.mechanicLat, longitude: payload.mechanicLng }
                        : null,
                polyline: payload.polyline ?? null,
            });
            setLoading(false);
        };

        socket.on('eta_update', handler);
        return () => { socket.off('eta_update', handler); };
    }, [socket, appointmentId]);

    return { ...eta, loading };
}

/** Formats an ISO timestamp to a local arrival hour, e.g. "14:30". */
export function formatEtaTime(isoString: string): string {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
