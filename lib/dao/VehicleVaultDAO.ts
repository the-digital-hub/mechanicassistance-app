import { apiClient } from '../api/apiClient';
import { ConfigService } from '../config/ConfigService';
import { mediaDAO } from './MediaDAO';

/** What the timeline of a vehicle is made of (`GET /api/vehicle-history/:vehicleId`). */
export type VaultItemType = 'service' | 'mileage' | 'obd' | 'manual' | 'document';

export interface VaultItem {
    id: string;
    type: VaultItemType;
    /** When it happened (ISO). */
    at: string;
    mileage?: number | null;
    title?: string | null;
    requestId?: string | null;
    /** Type-specific extras (price, technician, codes…); read defensively. */
    details?: Record<string, unknown> | null;
}

export interface VaultHistoryPage {
    vehicleId: string;
    items: VaultItem[];
    /** Pass as `before` to get the next, older page; null when there is no more. */
    nextBefore: string | null;
    /** Counters of the vehicle; the exact keys are read in `normalizeSummary`. */
    summary?: Record<string, unknown> | null;
}

export type VaultEntryKind = 'service' | 'repair' | 'inspection' | 'other';

export interface VaultEntryInput {
    kind: VaultEntryKind;
    /** A day, `YYYY-MM-DD`, never in the future. */
    occurredOn: string;
    title: string;
    mileage?: number | null;
    notes?: string | null;
    provider?: string | null;
    costCents?: number | null;
}

export type VaultDocumentKind = 'registration' | 'insurance' | 'invoice' | 'inspection' | 'other';

export interface VaultDocument {
    id: string;
    kind: VaultDocumentKind;
    title: string;
    fileKey?: string | null;
    fileUrl?: string | null;
    documentDate?: string | null;
    expiresAt?: string | null;
}

export interface VaultDocumentInput {
    kind: VaultDocumentKind;
    title: string;
    fileKey: string;
    /** A relative `/uploads/...` path, as the backend requires. */
    fileUrl: string;
    documentDate?: string | null;
    expiresAt?: string | null;
}

export interface VaultRecall {
    campaignNumber?: string | null;
    /** The day NHTSA received the report, `YYYY-MM-DD`. */
    reportedOn?: string | null;
    component?: string | null;
    summary?: string | null;
    consequence?: string | null;
    remedy?: string | null;
    parkIt?: boolean;
    parkOutside?: boolean;
    overTheAirUpdate?: boolean;
}

export interface VaultRecalls {
    /** `ok`, `insufficient_data` (the vehicle lacks make, model or year) or `unavailable` (NHTSA did not answer: unknown, not "none"). */
    status: 'ok' | 'insufficient_data' | 'unavailable';
    /** `model`: the list is by make, model and year, not by VIN — "what to check", not "yours is affected". */
    scope?: string;
    recalls: VaultRecall[];
}

const base = (vehicleId: string) => `/api/vehicle-history/${encodeURIComponent(vehicleId)}`;

class VehicleVaultDAO {
    getHistory(vehicleId: string, opts?: { types?: VaultItemType[]; limit?: number; before?: string | null }): Promise<VaultHistoryPage> {
        const q: string[] = [];
        if (opts?.types?.length) q.push(`types=${opts.types.join(',')}`);
        if (opts?.limit) q.push(`limit=${opts.limit}`);
        if (opts?.before) q.push(`before=${encodeURIComponent(opts.before)}`);
        return apiClient.get(`${base(vehicleId)}${q.length ? `?${q.join('&')}` : ''}`);
    }

    createEntry(vehicleId: string, entry: VaultEntryInput): Promise<unknown> {
        return apiClient.post(`${base(vehicleId)}/entries`, entry);
    }

    listDocuments(vehicleId: string): Promise<VaultDocument[]> {
        return apiClient.get(`${base(vehicleId)}/documents`);
    }

    /** Uploads the file first (media-service), then files it under the vehicle. */
    async addDocument(
        vehicleId: string,
        file: { uri: string; name?: string; mimeType?: string },
        meta: Pick<VaultDocumentInput, 'kind' | 'title' | 'documentDate' | 'expiresAt'>,
    ): Promise<unknown> {
        const up = await mediaDAO.uploadDocument(file.uri, { name: file.name, mimeType: file.mimeType });
        // The backend keeps only a relative `/uploads/...` path; MediaDAO absolutized it for display.
        const root = ConfigService.getApiBaseUrl().replace(/\/+$/, '');
        const fileUrl = up.url.startsWith(root) ? up.url.slice(root.length) : up.url;
        const body: VaultDocumentInput = { ...meta, fileKey: up.key, fileUrl };
        return apiClient.post(`${base(vehicleId)}/documents`, body);
    }

    getRecalls(vehicleId: string): Promise<VaultRecalls> {
        return apiClient.get(`${base(vehicleId)}/recalls`);
    }
}

export const vehicleVaultDAO = new VehicleVaultDAO();
