import { apiClient } from '../../api/apiClient';
import { TowStageDAO, towStageFrom } from '../TowStageDAO';

jest.mock('../../api/apiClient', () => ({ apiClient: { post: jest.fn(), get: jest.fn() } }));
const mockPost = apiClient.post as jest.Mock;
const mockGet = apiClient.get as jest.Mock;

describe('towStageFrom', () => {
    it('is the latest stage reached, from the times the server keeps', () => {
        expect(towStageFrom(null)).toBeNull();
        expect(towStageFrom({ hookedAt: null, enRouteDropoffAt: null, deliveredAt: null })).toBeNull();
        expect(towStageFrom({ hookedAt: '2026-12-16T10:00:00Z' })).toBe('hooked');
        expect(towStageFrom({ hookedAt: '2026-12-16T10:00:00Z', enRouteDropoffAt: '2026-12-16T10:05:00Z' })).toBe('en_route_dropoff');
        expect(towStageFrom({ hookedAt: 'a', enRouteDropoffAt: 'b', deliveredAt: 'c' })).toBe('delivered');
    });
});

describe('TowStageDAO', () => {
    beforeEach(() => { mockPost.mockReset(); mockGet.mockReset(); });

    it('marks a stage on the appointment, with nothing else for hooked and en_route_dropoff', async () => {
        mockPost.mockResolvedValue({ appointmentId: 'a1', stage: 'hooked' });
        await new TowStageDAO().mark('a1', 'hooked', { deliveryMiles: 5 });
        expect(mockPost).toHaveBeenCalledWith('/api/appointments/a1/tow-stage', { stage: 'hooked' });
    });

    it('sends where the vehicle was left only with delivered', async () => {
        mockPost.mockResolvedValue({});
        await new TowStageDAO().mark('a1', 'delivered', { deliveryLat: 25.7, deliveryLng: -80.2, deliveryMiles: 12.4 });
        expect(mockPost).toHaveBeenCalledWith('/api/appointments/a1/tow-stage', { stage: 'delivered', deliveryLat: 25.7, deliveryLng: -80.2, deliveryMiles: 12.4 });
    });

    it('reads the three times from the appointment, null when it has none', async () => {
        mockGet.mockResolvedValue({ hookedAt: '2026-12-16T10:00:00Z' });
        expect(await new TowStageDAO().times('a1')).toEqual({ hookedAt: '2026-12-16T10:00:00Z', enRouteDropoffAt: null, deliveredAt: null });
        expect(mockGet).toHaveBeenCalledWith('/api/appointments/a1');
    });
});
