import { pendingScopeChange, scopeChangeDAO, scopeChangeIdOf } from '../ScopeChangeDAO';

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../../api/apiClient', () => ({ apiClient: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a) } }));

describe('ScopeChangeDAO', () => {
    beforeEach(() => jest.clearAllMocks());

    it('reads the id under either name the server may use', () => {
        expect(scopeChangeIdOf({ id: 'a', status: 'pending', proposedTotal: '1', expiresAt: null })).toBe('a');
        expect(scopeChangeIdOf({ scopeChangeId: 'b', status: 'pending', proposedTotal: '1', expiresAt: null })).toBe('b');
        expect(scopeChangeIdOf(null)).toBeNull();
    });

    it('only a pending change with an id waits for the owner', () => {
        const change = { id: 'a', status: 'pending' as const, proposedTotal: '180.00', expiresAt: null };
        expect(pendingScopeChange({ scopeChange: change })).toBe(change);
        expect(pendingScopeChange({ scopeChange: { ...change, status: 'approved' } })).toBeNull();
        expect(pendingScopeChange({ scopeChange: { ...change, id: undefined } })).toBeNull();
        expect(pendingScopeChange({ scopeChange: null })).toBeNull();
        expect(pendingScopeChange(null)).toBeNull();
    });

    it('gets the pending change and what the job costs now from the request itself', async () => {
        mockGet.mockResolvedValue({ id: 'r1', price: '150.00', scopeChange: { id: 'sc1', status: 'pending', proposedTotal: '180.00', expiresAt: '2026-12-16T22:30:00.000Z' } });
        const found = await scopeChangeDAO.getPending('r1');
        expect(mockGet).toHaveBeenCalledWith('/api/assistance/r1');
        expect(found.change?.id).toBe('sc1');
        expect(found.currentTotal).toBe(150);
    });

    it('has no current total when the request carries no price', async () => {
        mockGet.mockResolvedValue({ id: 'r1', scopeChange: null });
        expect(await scopeChangeDAO.getPending('r1')).toEqual({ change: null, currentTotal: null });
    });

    it('approves and rejects with the id of the change', async () => {
        mockPost.mockResolvedValue({});
        await scopeChangeDAO.approve('r1', 'sc1');
        await scopeChangeDAO.reject('r1', 'sc1');
        expect(mockPost).toHaveBeenNthCalledWith(1, '/api/assistance/r1/scope-changes/sc1/approve', {});
        expect(mockPost).toHaveBeenNthCalledWith(2, '/api/assistance/r1/scope-changes/sc1/reject', {});
    });
});
