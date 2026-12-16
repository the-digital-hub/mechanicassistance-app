import { apiClient } from '../api/apiClient';
import { ApiError } from '../api/types';

export type PartsRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired';
export type PartsRequestKind = 'parts' | 'extras';

export interface PartsRequestPart { label: string; partNumber?: string | null; price: number }
export interface PartsRequestStore { name: string; address: string; latitude: number; longitude: number; phone?: string | null }

export interface PartsRequest {
    id: string;
    appointmentId: string;
    status: PartsRequestStatus;
    /** `extras`: what a locksmith adds on site (new keys, an extra service), priced item by item; it has no store. Missing = `parts`. */
    kind?: PartsRequestKind;
    parts: PartsRequestPart[];
    /** Null for `extras`: nothing is bought anywhere. */
    store: PartsRequestStore | null;
    total: number;
    reason: string | null;
    createdAt: string;
    respondedAt: string | null;
    paidAt: string | null;
    expiresAt: string;
    /** When the technician headed out to buy the parts / came back to the job (ISO). Null until then. */
    departedAt?: string | null;
    returnedAt?: string | null;
    /** The technician's last known position while out for the parts (the owner's map). */
    mechanicLocation?: { latitude: number; longitude: number; updatedAt?: string } | null;
}

export interface CreatePartsRequestInput {
    parts: PartsRequestPart[];
    /** Left out for `extras`. */
    store?: PartsRequestStore;
    kind?: PartsRequestKind;
    total: number;
}

/** The technician's parts purchase that the vehicle owner approves (and pays). Contract: docs/backend-parts-approval-request.md */
export class PartsRequestDAO {
    private base(appointmentId: string) { return `/api/appointments/${appointmentId}/parts-requests`; }

    create(appointmentId: string, input: CreatePartsRequestInput): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(this.base(appointmentId), input);
    }

    /** The latest request of the appointment, or null when there is none (404). */
    async getCurrent(appointmentId: string): Promise<PartsRequest | null> {
        try {
            return await apiClient.get<PartsRequest>(`${this.base(appointmentId)}/current`);
        } catch (e) {
            if (e instanceof ApiError && e.statusCode === 404) return null;
            throw e;
        }
    }

    /** Owner: charges the card. Throws ApiError 402 when the payment fails. */
    approve(appointmentId: string, requestId: string): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(`${this.base(appointmentId)}/${requestId}/approve`, {});
    }

    reject(appointmentId: string, requestId: string, reason?: string): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(`${this.base(appointmentId)}/${requestId}/reject`, reason ? { reason } : {});
    }

    /** Technician: headed out to buy the approved parts (the owner sees the status and the map). Idempotent. */
    depart(appointmentId: string, requestId: string): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(`${this.base(appointmentId)}/${requestId}/depart`, {});
    }

    /** Technician: back at the job with the parts. Idempotent. */
    returned(appointmentId: string, requestId: string): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(`${this.base(appointmentId)}/${requestId}/return`, {});
    }

    /** Technician: only while pending. */
    cancel(appointmentId: string, requestId: string): Promise<PartsRequest> {
        return apiClient.post<PartsRequest>(`${this.base(appointmentId)}/${requestId}/cancel`, {});
    }
}

export const partsRequestDAO = new PartsRequestDAO();
