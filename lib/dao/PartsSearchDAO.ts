import { apiClient } from '../api/apiClient';
import { PARTS_LOOKUP_LIVE } from '../parts';

export type PartFitment = 'confirmed' | 'likely' | 'unknown';

export interface PartCandidate {
    partNumber: string | null;
    brand: string | null;
    title: string;
    price: number | null;
    seller: string | null;
    url: string | null;
    fitment: PartFitment;
    source: string;
}

export interface PartsSearchResult { candidates: PartCandidate[]; vehicleLabel?: string }

/** Whether the "Find part #" action is offered: the real service, or the simulated answer in development builds only (a made-up part number must never reach a technician). */
export const partsLookupAvailable = PARTS_LOOKUP_LIVE || __DEV__;

/** Looks up part-number candidates for a part on the vehicle with that VIN. Contract: docs/backend-parts-lookup-request.md */
export class PartsSearchDAO {
    async search(input: { vin: string; part: string }): Promise<PartsSearchResult> {
        if (PARTS_LOOKUP_LIVE) return apiClient.post<PartsSearchResult>('/api/parts/search', input);
        await new Promise((resolve) => setTimeout(resolve, 1200));
        return {
            candidates: [
                { partNumber: 'DEV-1001-A', brand: 'Motorcraft', title: `${input.part} (simulated)`, price: 89.5, seller: 'Simulated seller', url: null, fitment: 'confirmed', source: 'simulated' },
                { partNumber: 'DEV-2002-B', brand: 'Duralast', title: `${input.part} (simulated)`, price: 64.99, seller: 'Simulated seller', url: null, fitment: 'likely', source: 'simulated' },
            ],
        };
    }
}

export const partsSearchDAO = new PartsSearchDAO();
