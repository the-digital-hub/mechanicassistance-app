import { apiClient } from '../api/apiClient';
import { IVehicleDAO, Vehicle, VinDecodeResult } from './interfaces';
import { withoutTrucks } from '../towing/trucks';

export class VehicleDAO implements IVehicleDAO {
    /** Works during sign-up too: the gateway accepts the signup token here. */
    async decodeVin(vin: string, modelYear?: number): Promise<VinDecodeResult> {
        const query = modelYear ? `?modelYear=${modelYear}` : '';
        return apiClient.get(`/api/vehicles/vin/${encodeURIComponent(vin)}${query}`);
    }

    async getByUser(userId: string): Promise<Vehicle[]> {
        const rows = await apiClient.get<Vehicle[]>(`/api/vehicles/user/${encodeURIComponent(userId)}`);
        // A tow provider's trucks are rows of the same table; they are not cars and must not turn up in the owner's lists or requests.
        return Array.isArray(rows) ? withoutTrucks(rows) : rows;
    }

    async create(vehicle: Vehicle): Promise<Vehicle> {
        return apiClient.post('/api/vehicles', vehicle);
    }

    async update(id: string, updates: Partial<Vehicle>): Promise<void> {
        return apiClient.patch(`/api/vehicles/${id}`, updates);
    }

    async delete(id: string): Promise<void> {
        return apiClient.delete(`/api/vehicles/${id}`);
    }
}

export const vehicleDAO = new VehicleDAO();
