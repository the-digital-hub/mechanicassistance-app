import { apiClient } from '../api/apiClient';

/** The stages of a tow after the check-in, in order. Contract: plataforma/grua-etapas-del-traslado.md (MA-725). */
export type TowStage = 'hooked' | 'en_route_dropoff' | 'delivered';
export const TOW_STAGES: TowStage[] = ['hooked', 'en_route_dropoff', 'delivered'];

/** The time each stage happened (ISO), null until it does. */
export interface TowStageTimes {
    hookedAt: string | null;
    enRouteDropoffAt: string | null;
    deliveredAt: string | null;
}

/** Where the vehicle was left: needed when the owner left the destination "to be agreed". */
export interface TowDelivery {
    deliveryAddress?: string;
    deliveryLat?: number;
    deliveryLng?: number;
    /** 0 to 2000. */
    deliveryMiles?: number;
}

/** The latest stage reached, from the times the server keeps. Null before the vehicle is hooked up. */
export function towStageFrom(times: Partial<TowStageTimes> | null | undefined): TowStage | null {
    if (times?.deliveredAt) return 'delivered';
    if (times?.enRouteDropoffAt) return 'en_route_dropoff';
    if (times?.hookedAt) return 'hooked';
    return null;
}

/**
 * The tow provider says where the job is (`POST /api/appointments/:id/tow-stage`): the owner sees it live. Each stage is sent once and in order;
 * sending one again returns the time already kept and notifies nobody twice, so a retry is safe.
 */
export class TowStageDAO {
    mark(appointmentId: string, stage: TowStage, delivery?: TowDelivery): Promise<TowStageTimes & { appointmentId: string; stage: TowStage }> {
        return apiClient.post(`/api/appointments/${appointmentId}/tow-stage`, { stage, ...(stage === 'delivered' ? delivery : {}) });
    }

    /** The three times of the appointment (they come with `GET /api/appointments/:id`). */
    async times(appointmentId: string): Promise<TowStageTimes> {
        const a = await apiClient.get<Partial<TowStageTimes>>(`/api/appointments/${appointmentId}`);
        return { hookedAt: a?.hookedAt ?? null, enRouteDropoffAt: a?.enRouteDropoffAt ?? null, deliveredAt: a?.deliveredAt ?? null };
    }
}

export const towStageDAO = new TowStageDAO();
