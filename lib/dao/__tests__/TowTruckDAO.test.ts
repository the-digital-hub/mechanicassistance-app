import { towTruckDAO } from '../TowTruckDAO';
import { vehicleDAO } from '../VehicleDAO';
import { NO_EQUIPMENT, buildCreateDto } from '../../towing/trucks';

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
jest.mock('../../api/apiClient', () => ({
    apiClient: {
        get: (...a: unknown[]) => mockGet(...a),
        post: (...a: unknown[]) => mockPost(...a),
        patch: (...a: unknown[]) => mockPatch(...a),
        delete: (...a: unknown[]) => mockDelete(...a),
    },
}));

const truck = {
    vin: '1FDUX5GT0PEC12345', make: 'Ford', model: 'F-550', year: 2023, plate: 'ABC1234', unitNumber: '', status: 'active' as const,
    mechanisms: ['flatbed' as const], tonnage: 'light' as const, equipment: { ...NO_EQUIPMENT }, equipmentDetails: {},
};

beforeEach(() => jest.clearAllMocks());

describe('TowTruckDAO', () => {
    it('lists the organization\'s vehicles and keeps only its tow trucks', async () => {
        const dto = buildCreateDto(truck, { userId: 'u1', organizationId: 'org-1' });
        mockGet.mockResolvedValue({ items: [{ id: 't1', ...dto, organizationId: 'org-1' }, { id: 'c1', organizationId: 'org-1', make: 'Kia', model: 'Sportage', details: '' }, { id: 't2', ...dto, organizationId: 'org-2' }] });
        const trucks = await towTruckDAO.list('org-1');
        expect(mockGet).toHaveBeenCalledWith('/api/vehicles', { organizationId: 'org-1' });
        expect(trucks.map((t) => t.id)).toEqual(['t1']);
    });

    it('reads a bare array too, and an empty answer as no trucks', async () => {
        mockGet.mockResolvedValueOnce([]);
        expect(await towTruckDAO.list('org-1')).toEqual([]);
        mockGet.mockResolvedValueOnce(null);
        expect(await towTruckDAO.list('org-1')).toEqual([]);
    });

    it('creates, updates and removes through /api/vehicles', async () => {
        mockPost.mockResolvedValue({ id: 'new' });
        await towTruckDAO.create(truck, { userId: 'u1', organizationId: 'org-1' });
        expect(mockPost).toHaveBeenCalledWith('/api/vehicles', expect.objectContaining({ organizationId: 'org-1', userId: 'u1', vin: '1FDUX5GT0PEC12345' }));
        await towTruckDAO.update('t1', truck, { organizationId: 'org-1', existing: { vin: '1FDUX5GT0PEC12345', make: 'Ford', model: 'F-550' } });
        expect(mockPatch).toHaveBeenCalledWith('/api/vehicles/t1', expect.objectContaining({ organizationId: 'org-1' }));
        expect(mockPatch.mock.calls[0][1]).not.toHaveProperty('vin');
        await towTruckDAO.remove('t1');
        expect(mockDelete).toHaveBeenCalledWith('/api/vehicles/t1');
    });
});

describe('the owner\'s vehicle list', () => {
    it('does not show a tow truck as a car', async () => {
        const dto = buildCreateDto(truck, { userId: 'u1', organizationId: 'org-1' });
        mockGet.mockResolvedValue([{ id: 'c1', details: 'daily driver' }, { id: 't1', details: dto.details }]);
        const cars = await vehicleDAO.getByUser('u1');
        expect(cars.map((c) => c.id)).toEqual(['c1']);
    });
});
