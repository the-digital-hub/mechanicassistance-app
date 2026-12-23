import { renderHook, waitFor } from '@testing-library/react-native';

const mockGetCurrent = jest.fn();
jest.mock('@/lib/dao/PartsRequestDAO', () => ({ partsRequestDAO: { getCurrent: (...a: unknown[]) => mockGetCurrent(...a) } }));

const approvedExtras = {
    id: 'r1', appointmentId: 'a1', status: 'approved', kind: 'extras', store: null,
    parts: [{ label: 'New key', price: 120 }, { label: 'Programming', price: 45.5 }], total: 165.5,
};

// Each test uses its own appointment id: the hook shares what it resolved between cards.
let n = 0;
const nextId = () => `appt-${++n}`;

describe('extrasSum', () => {
    it('adds the extras up, to the cent, and ignores a price that is not a number', () => {
        const { extrasSum } = require('../useApprovedExtras');
        expect(extrasSum([{ label: 'New key', price: 120 }, { label: 'Programming', price: 45.5 }])).toBeCloseTo(165.5, 2);
        expect(extrasSum([{ label: 'x', price: Number.NaN }, { label: 'y', price: 10 }])).toBe(10);
        expect(extrasSum([])).toBe(0);
    });
});

describe('useApprovedExtras', () => {
    beforeEach(() => jest.clearAllMocks());

    it('lists the extras the owner approved on a finished locksmith job', async () => {
        mockGetCurrent.mockResolvedValue(approvedExtras);
        const { useApprovedExtras } = require('../useApprovedExtras');
        const { result } = renderHook(() => useApprovedExtras(nextId(), true));
        await waitFor(() => expect(result.current).toEqual([{ label: 'New key', price: 120 }, { label: 'Programming', price: 45.5 }]));
    });

    it('asks for nothing while it is off', async () => {
        const { useApprovedExtras } = require('../useApprovedExtras');
        const { result } = renderHook(() => useApprovedExtras(nextId(), false));
        expect(result.current).toEqual([]);
        expect(mockGetCurrent).not.toHaveBeenCalled();
    });

    it.each([
        ['declined', { ...approvedExtras, status: 'rejected' }],
        ['still pending', { ...approvedExtras, status: 'pending' }],
        ['parts bought at a store', { ...approvedExtras, kind: 'parts', store: { name: 'AutoZone' } }],
        ['no request at all', null],
    ])('shows nothing when it was %s', async (_name, request) => {
        mockGetCurrent.mockResolvedValue(request);
        const { useApprovedExtras } = require('../useApprovedExtras');
        const { result } = renderHook(() => useApprovedExtras(nextId(), true));
        await waitFor(() => expect(mockGetCurrent).toHaveBeenCalled());
        expect(result.current).toEqual([]);
    });

    it('asks once per appointment, however many times its card is drawn', async () => {
        mockGetCurrent.mockResolvedValue(approvedExtras);
        const { useApprovedExtras } = require('../useApprovedExtras');
        const id = nextId();
        const first = renderHook(() => useApprovedExtras(id, true));
        await waitFor(() => expect(first.result.current).toHaveLength(2));
        const second = renderHook(() => useApprovedExtras(id, true));
        expect(second.result.current).toHaveLength(2);
        expect(mockGetCurrent).toHaveBeenCalledTimes(1);
    });

    it('keeps the card as it was when the server fails', async () => {
        mockGetCurrent.mockRejectedValue(new Error('boom'));
        const { useApprovedExtras } = require('../useApprovedExtras');
        const { result } = renderHook(() => useApprovedExtras(nextId(), true));
        await waitFor(() => expect(mockGetCurrent).toHaveBeenCalled());
        expect(result.current).toEqual([]);
    });
});
