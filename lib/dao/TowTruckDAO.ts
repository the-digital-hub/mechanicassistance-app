import { apiClient } from '../api/apiClient';
import { TowTruck, TowTruckInput, VehicleRow, buildCreateDto, buildUpdateDto, mapVehicleRowToTruck } from '../towing/trucks';

/** The list as the API answers it: a bare array or wrapped in `items` / `vehicles` / `data`. */
function rowsOf(raw: unknown): VehicleRow[] {
    if (Array.isArray(raw)) return raw as VehicleRow[];
    if (raw && typeof raw === 'object') {
        const o = raw as Record<string, unknown>;
        for (const key of ['items', 'vehicles', 'data']) if (Array.isArray(o[key])) return o[key] as VehicleRow[];
    }
    return [];
}

/**
 * The provider's trucks, kept where the Towing portal keeps them: vehicles of the provider's organization (`/api/vehicles`), told apart from
 * cars by the `ma_towing_*` marker. There is no separate truck endpoint; see lib/towing/trucks.ts.
 */
export class TowTruckDAO {
    async list(organizationId: string): Promise<TowTruck[]> {
        const raw = await apiClient.get<unknown>('/api/vehicles', { organizationId });
        return rowsOf(raw)
            .map((row) => mapVehicleRowToTruck(row, organizationId))
            .filter((t): t is TowTruck => t !== null);
    }

    async create(truck: TowTruckInput, ctx: { userId: string; organizationId: string }): Promise<VehicleRow> {
        return apiClient.post<VehicleRow>('/api/vehicles', buildCreateDto(truck, ctx));
    }

    async update(id: string, truck: TowTruckInput, ctx: { organizationId: string; existing: Pick<TowTruck, 'vin' | 'make' | 'model'> }): Promise<void> {
        await apiClient.patch(`/api/vehicles/${encodeURIComponent(id)}`, buildUpdateDto(truck, ctx));
    }

    async remove(id: string): Promise<void> {
        await apiClient.delete(`/api/vehicles/${encodeURIComponent(id)}`);
    }
}

export const towTruckDAO = new TowTruckDAO();
