import { apiClient } from '../api/apiClient';
import { AssistanceRequest } from './interfaces';

export type ScopeChangeStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** A price change the provider proposes in the middle of a tow or a locksmith job; the owner approves it (and pays the difference) or declines it. */
export interface ScopeChange {
    /** The server may name it `id` or `scopeChangeId`: read it with `scopeChangeIdOf`. */
    id?: string;
    scopeChangeId?: string;
    status: ScopeChangeStatus;
    /** The new total of the job, in dollars ("180.00"). */
    proposedTotal: string | number | null;
    /** ISO time when it lapses by itself (30 minutes after the proposal). */
    expiresAt: string | null;
    decidedAt?: string | null;
    reason?: string | null;
}

export function scopeChangeIdOf(change: ScopeChange | null | undefined): string | null {
    return change?.id ?? change?.scopeChangeId ?? null;
}

/** The `scopeChange` of the request, when it is waiting for the owner. */
export function pendingScopeChange(request: Pick<AssistanceRequest, 'scopeChange'> | null | undefined): ScopeChange | null {
    const change = request?.scopeChange;
    return change && change.status === 'pending' && scopeChangeIdOf(change) ? change : null;
}

/**
 * Owner side of the scope change (tow and locksmith). Contract: plataforma/cerrajeria-en-la-app-contrato.md (analysis repo).
 * Approving holds the difference: 402 when the card or the balance is short (it stays pending, so it can be retried);
 * 409 `scope_change_expired` / `scope_change_not_pending` when it lapsed or was already answered.
 */
export class ScopeChangeDAO {
    private base(requestId: string) { return `/api/assistance/${requestId}/scope-changes`; }

    /** The change waiting for the owner (it comes with the request itself), and what the job costs the owner now. */
    async getPending(requestId: string): Promise<{ change: ScopeChange | null; currentTotal: number | null }> {
        const request = await apiClient.get<AssistanceRequest | null>(`/api/assistance/${requestId}`);
        const price = Number(String(request?.price ?? '').replace(/[^0-9.]/g, ''));
        return { change: pendingScopeChange(request), currentTotal: Number.isFinite(price) && price > 0 ? price : null };
    }

    approve(requestId: string, scopeChangeId: string): Promise<unknown> {
        return apiClient.post(`${this.base(requestId)}/${scopeChangeId}/approve`, {});
    }

    reject(requestId: string, scopeChangeId: string): Promise<unknown> {
        return apiClient.post(`${this.base(requestId)}/${scopeChangeId}/reject`, {});
    }
}

export const scopeChangeDAO = new ScopeChangeDAO();
