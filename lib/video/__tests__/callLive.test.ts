import { isVideoCallLive } from '../callLive';

describe('isVideoCallLive', () => {
    it('is live while the call is open and the request is too', () => {
        expect(isVideoCallLive('accepted', { status: 'accepted' })).toBe(true);
        expect(isVideoCallLive('in_progress')).toBe(true);
    });
    it('is not live when the request is closed, even if the call state lags', () => {
        expect(isVideoCallLive('accepted', { status: 'completed' })).toBe(false);
        expect(isVideoCallLive('in_progress', { status: 'accepted', completedAt: '2026-12-04T23:25:00Z' })).toBe(false);
        expect(isVideoCallLive('accepted', { status: 'cancelled' })).toBe(false);
    });
    it('is not live when the call itself is over', () => {
        expect(isVideoCallLive('completed', { status: 'accepted' })).toBe(false);
        expect(isVideoCallLive(undefined)).toBe(false);
    });
});
