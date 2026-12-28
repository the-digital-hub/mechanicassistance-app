import { apiClient } from '../api/apiClient';
import { ApiError } from '../api/types';
import { asScheduled } from '../tires/offers';
import { ConfigService } from '../config/ConfigService';
import { AssistanceClientSummary, AssistanceOfferSummary, FinalQuoteView, MarketplaceOffer, AssistanceRequest, AssistanceSummary, IAssistanceDAO, MarketplaceRequest, OfferInput } from './interfaces';

export class AssistanceDAO implements IAssistanceDAO {
    async getAll(filters?: { userId?: string; mechanicId?: string; status?: string; zip?: string; lat?: number; lng?: number; radiusKm?: number }): Promise<AssistanceRequest[]> {
        let url = '/api/assistance';
        if (filters) {
            const params = new URLSearchParams(filters as any);
            url += `?${params.toString()}`;
        }
        const rows = await apiClient.get<AssistanceRequest[]>(url);
        return Array.isArray(rows) ? rows.map(asScheduled) : rows;
    }

    async getById(id: string): Promise<AssistanceRequest | null> {
        return asScheduled(await apiClient.get<AssistanceRequest | null>(`/api/assistance/${id}`));
    }

    /** Title, address and date of many jobs in one call (at most 200). Ids the caller cannot see are left out. */
    async summaries(ids: string[]): Promise<AssistanceSummary[]> {
        if (ids.length === 0) return [];
        return apiClient.post('/api/assistance/summaries', { ids: [...new Set(ids)].slice(0, 200) });
    }

    /** The mechanic's offer as the owner reviews it: who, how much, and until when it is held. */
    async getOfferSummary(id: string): Promise<AssistanceOfferSummary> {
        return apiClient.get(`/api/assistance/${id}/offer-summary`);
    }

    /** The vehicle owner as the assigned mechanic sees them: rating, jobs done, verified, member since. */
    async getClientSummary(id: string): Promise<AssistanceClientSummary> {
        return apiClient.get(`/api/assistance/${id}/client-summary`);
    }

    /**
     * A technician takes back their offer on an immediate or video request the owner has not answered. Only their offer goes: the request stays
     * open for the others. 404 when it is not their offer, 409 `offer_not_withdrawable` when the owner already answered.
     */
    async withdrawOffer(id: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/withdraw-offer`, {});
    }

    async updateStatus(id: string, mechanicId: string, status: string, extra?: { eta?: string; price?: string }): Promise<void> {
        return apiClient.patch(`/api/assistance/${id}`, { mechanicId, status, ...extra });
    }

    async create(request: Partial<AssistanceRequest>): Promise<AssistanceRequest> {
        try {
            return await apiClient.post('/api/assistance', request);
        } catch (err) {
            // A backend that does not know the owner's time zone yet rejects the field (whitelisted DTO):
            // the request is the same without it, so send it again that way.
            if (request.timezone && err instanceof ApiError && err.statusCode === 400 && /timezone.*should not exist|should not exist.*timezone/i.test(err.apiMessage ?? err.message)) {
                const { timezone: _timezone, ...withoutZone } = request;
                return apiClient.post('/api/assistance', withoutZone);
            }
            throw err;
        }
    }

    /**
     * Hides a request from the calling mechanic's feed (expires server-side,
     * 24h by default). The gateway injects the mechanic's identity.
     */
    async reject(id: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/reject`, {});
    }

    /**
     * The tow provider's feed (MA-719): open towing requests, which are born without a price and are quoted with offers, so the plain feed
     * leaves them out. Position and radius are optional: without a position the server does not narrow by distance.
     */
    async getTowingFeed(position?: { lat: number; lng: number; radiusMiles?: number }): Promise<AssistanceRequest[]> {
        const params = new URLSearchParams({ status: 'pending', assistanceType: 'towing' });
        if (position) {
            params.set('lat', String(position.lat));
            params.set('lng', String(position.lng));
            if (position.radiusMiles) params.set('radiusMiles', String(position.radiusMiles));
        }
        const result = await apiClient.get<AssistanceRequest[] | { requests?: AssistanceRequest[]; items?: AssistanceRequest[] }>(`/api/assistance?${params.toString()}`);
        if (Array.isArray(result)) return result;
        return result?.requests ?? result?.items ?? [];
    }

    /**
     * The locksmith provider's feed: open locksmith requests (`GET /assistance?status=pending`, the contract of the locksmith portal). The type is
     * asked for and checked again here, so a server that ignores the filter still only hands over locksmith requests. Position and radius are
     * optional: without a position the server does not narrow by distance.
     */
    async getLocksmithFeed(position?: { lat: number; lng: number; radiusMiles?: number }): Promise<AssistanceRequest[]> {
        const params = new URLSearchParams({ status: 'pending', assistanceType: 'locksmith' });
        if (position) {
            params.set('lat', String(position.lat));
            params.set('lng', String(position.lng));
            if (position.radiusMiles) params.set('radiusMiles', String(position.radiusMiles));
        }
        const result = await apiClient.get<AssistanceRequest[] | { requests?: AssistanceRequest[]; items?: AssistanceRequest[] }>(`/api/assistance?${params.toString()}`);
        const list = Array.isArray(result) ? result : result?.requests ?? result?.items ?? [];
        return list.filter((r) => r?.assistanceType === 'locksmith' || r?.type === 'locksmith');
    }

    /** Provider side: open scheduled requests inside the provider's services and reach, nearest first. */
    async getMarketplaceRequests(): Promise<MarketplaceRequest[]> {
        const result = await apiClient.get<MarketplaceRequest[] | { requests?: MarketplaceRequest[]; items?: MarketplaceRequest[] }>(
            '/api/marketplace/requests',
        );
        if (Array.isArray(result)) return result;
        return result?.requests ?? result?.items ?? [];
    }

    /** One request of the marketplace feed. Outside the provider's reach it is a 404. */
    async getMarketplaceRequest(id: string): Promise<MarketplaceRequest | null> {
        try {
            return await apiClient.get<MarketplaceRequest>(`/api/marketplace/requests/${id}`);
        } catch (error) {
            if (error instanceof ApiError && error.statusCode === 404) return null;
            throw error;
        }
    }

    /** Sends (or replaces) the provider's quote. */
    async submitOffer(id: string, offer: OfferInput): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/offers`, offer);
    }

    /** A tow provider's quote: one total price and when they can arrive. The towing offers endpoint takes nothing else yet. */
    async submitTowingOffer(id: string, offer: { price: string; eta: string; note?: string }): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/offers`, { price: offer.price, eta: offer.eta, ...(offer.note ? { note: offer.note } : {}) });
    }

    /** A locksmith's quote: the same body and endpoint as the tow provider's (`{ price, eta }`), for a locksmith request (MA-726). */
    async submitLocksmithOffer(id: string, offer: { price: string; eta: string; note?: string }): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/offers`, { price: offer.price, eta: offer.eta, ...(offer.note ? { note: offer.note } : {}) });
    }

    /**
     * Offers received by a scheduled request. The owner sees all of them; the answer may come as a
     * bare list or wrapped, so both are accepted.
     */
    async getOffers(id: string): Promise<MarketplaceOffer[]> {
        const result = await apiClient.get<MarketplaceOffer[] | { offers?: MarketplaceOffer[]; items?: MarketplaceOffer[] }>(
            `/api/assistance/${id}/offers`,
        );
        if (Array.isArray(result)) return result;
        return result?.offers ?? result?.items ?? [];
    }

    /**
     * Picks an offer. `expectedTotal` must be exactly the `customerTotal.amount` the owner was shown:
     * the server recalculates and answers 409 `price_changed` if it moved, holding nothing.
     */
    async selectOffer(id: string, offerId: string, expectedTotal: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/offers/${offerId}/select`, { expectedTotal });
    }

    /** Reopens the offer window for more hours (1 to 168), counted from now or from the current close. */
    async extendOffers(id: string, hours: number): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/offers/extend`, { hours });
    }

    /** The open final-quote proposal of a service, or null when there is none (404). */
    async getFinalQuote(id: string): Promise<FinalQuoteView | null> {
        try {
            const result = await apiClient.get<FinalQuoteView | null>(`/api/assistance/${id}/final-quote`);
            return result?.quote ? result : null;
        } catch (error) {
            if (error instanceof ApiError && error.statusCode === 404) return null;
            throw error;
        }
    }

    /** Approves the proposal. `expectedTotal` is the `customerTotal.amount` shown; only the difference is held. */
    async approveFinalQuote(id: string, quoteId: string, expectedTotal: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/final-quote/${quoteId}/approve`, { expectedTotal });
    }

    /** Rejects it: no money moves and the service ends with only the diagnostic. */
    async rejectFinalQuote(id: string, quoteId: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/final-quote/${quoteId}/reject`, {});
    }

    /** Changes the card (or `'wallet'`) the request is charged to. Only its owner may. */
    async setPaymentMethod(id: string, paymentMethodId: string): Promise<void> {
        await apiClient.post(`/api/assistance/${id}/payment-method`, { paymentMethodId });
    }

    /**
     * Uploads a local image URI to S3 and returns the permanent URL.
     * React Native FormData accepts { uri, type, name } as a file object.
     */
    async uploadPhoto(localUri: string): Promise<string> {
        const filename = localUri.split('/').pop() || 'photo.jpg';
        const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
        const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';

        const formData = new FormData();
        formData.append('photo', { uri: localUri, type: mimeType, name: filename } as any);

        const result = await apiClient.upload<{ key: string; url: string }>('/api/photos/upload', formData);
        return this.absoluteUrl(result.url);
    }

    /**
     * Uploads a local video URI and returns the permanent URL. Same contract as
     * `uploadPhoto`, but the media service caps videos at 250 MB and only accepts
     * mp4 / mov / webm.
     */
    async uploadVideo(localUri: string): Promise<string> {
        const filename = localUri.split('/').pop() || 'video.mp4';
        const ext = filename.split('.').pop()?.toLowerCase() || 'mp4';
        const mimeType =
            ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';

        const formData = new FormData();
        formData.append('video', { uri: localUri, type: mimeType, name: filename } as any);

        const result = await apiClient.upload<{ key: string; url: string }>('/api/videos/upload', formData);
        return this.absoluteUrl(result.url);
    }

    /**
     * Media service returns a relative path (/uploads/filename); make it
     * absolute. `baseUrl` is not guaranteed to be free of a trailing slash
     * (it can come from the remote bootstrap config, not just the hardcoded
     * fallback — see ConfigService), so trim it defensively: baseUrl + '/'
     * + '/uploads/x' has silently produced double-slash URLs before, which
     * 404 (Express does not collapse '//' for routing) even though the
     * single-slash form serves fine. See docs/backend-contract.md's "Media
     * URL contract" section.
     */
    private absoluteUrl(url: string): string {
        if (url.startsWith('http')) return url;
        const baseUrl = ConfigService.getApiBaseUrl().replace(/\/+$/, '');
        return `${baseUrl}${url.startsWith('/') ? url : `/${url}`}`;
    }
}

export const assistanceDAO = new AssistanceDAO();
