import { assistanceDAO } from '../AssistanceDAO';

const mockPost = jest.fn();
jest.mock('../../api/apiClient', () => ({
    apiClient: { get: jest.fn(), post: (...a: unknown[]) => mockPost(...a), patch: jest.fn(), delete: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

describe('assistanceDAO.submitTowingOffer', () => {
    it('posts the price and the arrival to the offers of the request, and nothing else', async () => {
        mockPost.mockResolvedValue({});
        await assistanceDAO.submitTowingOffer('r1', { price: '180.00', eta: '45 min', ...({ quoteType: 'fixed', description: 'x' } as object) } as { price: string; eta: string });
        expect(mockPost).toHaveBeenCalledWith('/api/assistance/r1/offers', { price: '180.00', eta: '45 min' });
    });

    it('adds the note only when the offer has one', async () => {
        mockPost.mockResolvedValue({});
        await assistanceDAO.submitTowingOffer('r1', { price: '180.00', eta: '45 min', note: 'Includes the winch' });
        expect(mockPost).toHaveBeenLastCalledWith('/api/assistance/r1/offers', { price: '180.00', eta: '45 min', note: 'Includes the winch' });
        await assistanceDAO.submitLocksmithOffer('r2', { price: '85.00', eta: '20 min', note: 'Includes the key' });
        expect(mockPost).toHaveBeenLastCalledWith('/api/assistance/r2/offers', { price: '85.00', eta: '20 min', note: 'Includes the key' });
        await assistanceDAO.submitLocksmithOffer('r3', { price: '85.00', eta: '20 min' });
        expect(mockPost).toHaveBeenLastCalledWith('/api/assistance/r3/offers', { price: '85.00', eta: '20 min' });
    });

    it('lets the error of the server through', async () => {
        mockPost.mockRejectedValue(new Error('403'));
        await expect(assistanceDAO.submitTowingOffer('r1', { price: '1.00', eta: '15 min' })).rejects.toThrow('403');
    });
});
