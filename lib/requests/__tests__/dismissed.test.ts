import { dismissRequest, dismissedRequestIds, restoreAllRequests, restoreRequest } from '../dismissed';

describe('dismissed requests', () => {
    beforeEach(() => restoreAllRequests());

    it('hides a request and brings it back', () => {
        dismissRequest('a');
        expect(dismissedRequestIds().has('a')).toBe(true);
        restoreRequest('a');
        expect(dismissedRequestIds().has('a')).toBe(false);
    });

    it('brings every hidden request back at once', () => {
        dismissRequest('a');
        dismissRequest('b');
        expect(dismissedRequestIds().size).toBe(2);
        restoreAllRequests();
        expect(dismissedRequestIds().size).toBe(0);
    });

    it('gives a new set when something changes (so screens re-render) and the same one when nothing does', () => {
        const before = dismissedRequestIds();
        dismissRequest('a');
        const after = dismissedRequestIds();
        expect(after).not.toBe(before);
        dismissRequest('a');
        expect(dismissedRequestIds()).toBe(after);
        restoreRequest('zzz');
        expect(dismissedRequestIds()).toBe(after);
    });
});
