import { assistanceDAO } from '../AssistanceDAO';

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../../api/apiClient', () => ({
    apiClient: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), patch: jest.fn(), delete: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

describe('the locksmith provider feed', () => {
    it('asks for the pending locksmith requests, with the position and reach when there is one', async () => {
        mockGet.mockResolvedValue([]);
        await assistanceDAO.getLocksmithFeed({ lat: 25.7, lng: -80.2, radiusMiles: 50 });
        const url = String(mockGet.mock.calls[0][0]);
        expect(url).toContain('/api/assistance?');
        expect(url).toContain('status=pending');
        expect(url).toContain('assistanceType=locksmith');
        expect(url).toContain('lat=25.7');
        expect(url).toContain('lng=-80.2');
        expect(url).toContain('radiusMiles=50');
    });

    it('does not narrow by distance without a position', async () => {
        mockGet.mockResolvedValue([]);
        await assistanceDAO.getLocksmithFeed();
        expect(String(mockGet.mock.calls[0][0])).not.toContain('lat=');
    });

    it('keeps only locksmith requests even when the server ignores the filter, in a list or in a wrapper', async () => {
        const rows = [
            { id: 'a', assistanceType: 'locksmith' },
            { id: 'b', assistanceType: 'towing' },
            { id: 'c', type: 'locksmith' },
            { id: 'd', type: 'immediate' },
        ];
        mockGet.mockResolvedValueOnce(rows);
        expect((await assistanceDAO.getLocksmithFeed()).map((r) => r.id)).toEqual(['a', 'c']);
        mockGet.mockResolvedValueOnce({ requests: rows });
        expect((await assistanceDAO.getLocksmithFeed()).map((r) => r.id)).toEqual(['a', 'c']);
        mockGet.mockResolvedValueOnce({ items: rows });
        expect((await assistanceDAO.getLocksmithFeed()).map((r) => r.id)).toEqual(['a', 'c']);
        mockGet.mockResolvedValueOnce(null);
        expect(await assistanceDAO.getLocksmithFeed()).toEqual([]);
    });
});

describe('the locksmith quote', () => {
    it('sends the price and the arrival to the offers of the request, and nothing else', async () => {
        mockPost.mockResolvedValue({});
        await assistanceDAO.submitLocksmithOffer('req-1', { price: '85.00', eta: '20 min' });
        expect(mockPost).toHaveBeenCalledWith('/api/assistance/req-1/offers', { price: '85.00', eta: '20 min' });
    });
});
