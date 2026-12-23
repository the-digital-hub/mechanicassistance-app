import { groupRequests, requestGroupOf } from '@/lib/dashboard/requestGroups';

describe('requestGroupOf', () => {
    it('puts work under way in ongoing', () => {
        for (const status of ['started', 'in_progress', 'awaiting_confirmation', 'disputed']) expect(requestGroupOf({ status })).toBe('ongoing');
    });
    it('puts accepted ones in upcoming', () => {
        expect(requestGroupOf({ status: 'accepted', type: 'scheduled' })).toBe('upcoming');
        expect(requestGroupOf({ status: 'accepted', type: 'immediate' })).toBe('upcoming');
    });
    it('splits pending/offered into quotes (scheduled) and searching (the rest)', () => {
        expect(requestGroupOf({ status: 'pending', type: 'scheduled' })).toBe('quotes');
        expect(requestGroupOf({ status: 'offered', type: 'scheduled' })).toBe('quotes');
        expect(requestGroupOf({ status: 'pending', type: 'immediate' })).toBe('searching');
        expect(requestGroupOf({ status: 'pending' })).toBe('searching');
    });
});

describe('groupRequests', () => {
    it('orders groups and drops the empty ones, keeping the list order inside each', () => {
        const list = [
            { id: 'a', status: 'pending', type: 'immediate' },
            { id: 'b', status: 'accepted', type: 'scheduled' },
            { id: 'c', status: 'in_progress', type: 'immediate' },
            { id: 'd', status: 'accepted', type: 'immediate' },
        ];
        const g = groupRequests(list);
        expect(g.map((x) => x.group)).toEqual(['ongoing', 'upcoming', 'searching']);
        expect(g[1].items.map((x) => x.id)).toEqual(['b', 'd']);
    });
});
