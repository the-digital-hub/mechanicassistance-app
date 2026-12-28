import { renderHook } from '@testing-library/react-native';

import { useNewRequestAlert } from '../useNewRequestAlert';

const mockShow = jest.fn();
const mockCurrent = jest.fn();
jest.mock('../inAppAlerts', () => ({
    showInAppBanner: (b: unknown) => mockShow(b),
    routeIsCurrent: (...args: unknown[]) => mockCurrent(...args),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/dashboard' }));
jest.mock('@/lib/i18n', () => ({ __esModule: true, default: { t: (key: string) => key } }));

type Item = { id: string };
const run = (initial: { items: Item[]; loading?: boolean; enabled?: boolean; kind?: 'towing' | 'locksmith' }) =>
    renderHook((p: { items: Item[]; loading: boolean; enabled: boolean; kind: 'towing' | 'locksmith' }) => useNewRequestAlert(p.items, p.loading, p.enabled, p.kind), {
        initialProps: { items: initial.items, loading: initial.loading ?? false, enabled: initial.enabled ?? true, kind: initial.kind ?? 'towing' },
    });

describe('useNewRequestAlert', () => {
    beforeEach(() => {
        mockShow.mockReset();
        mockCurrent.mockReset().mockReturnValue(false);
    });

    it('does not alert for what is already in the first list', () => {
        run({ items: [{ id: 'a' }, { id: 'b' }] });
        expect(mockShow).not.toHaveBeenCalled();
    });

    it('waits while the list is loading, and seeds from the first finished read', () => {
        const hook = run({ items: [], loading: true });
        hook.rerender({ items: [{ id: 'a' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).not.toHaveBeenCalled();
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).toHaveBeenCalledTimes(1);
    });

    it('alerts once for a request that appears, with the id the push uses and the way to open it', () => {
        const hook = run({ items: [{ id: 'a' }] });
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).toHaveBeenCalledWith({
            id: 'new_request:n1',
            title: 'inAppAlert.newTowTitle',
            body: 'inAppAlert.newTowBody',
            route: { pathname: '/assist/[id]', params: { id: 'n1' } },
        });
        // The same list read again is not a new request.
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).toHaveBeenCalledTimes(1);
    });

    it('rings once for a batch of requests that arrive together', () => {
        const hook = run({ items: [{ id: 'a' }] });
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }, { id: 'n2' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).toHaveBeenCalledTimes(1);
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }, { id: 'n2' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).toHaveBeenCalledTimes(1);
    });

    it('says "locksmith" for a locksmith feed', () => {
        const hook = run({ items: [], kind: 'locksmith' });
        hook.rerender({ items: [{ id: 'n1' }], loading: false, enabled: true, kind: 'locksmith' });
        expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ title: 'inAppAlert.newLocksmithTitle', body: 'inAppAlert.newLocksmithBody' }));
    });

    it('does not alert when the person is already looking at that request', () => {
        mockCurrent.mockReturnValue(true);
        const hook = run({ items: [] });
        hook.rerender({ items: [{ id: 'n1' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).not.toHaveBeenCalled();
    });

    it('does nothing while disabled, and starts fresh when enabled again', () => {
        const hook = run({ items: [{ id: 'a' }], enabled: false });
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }], loading: false, enabled: false, kind: 'towing' });
        expect(mockShow).not.toHaveBeenCalled();
        // Enabled again: what is there then is the starting point, not news.
        hook.rerender({ items: [{ id: 'a' }, { id: 'n1' }], loading: false, enabled: true, kind: 'towing' });
        expect(mockShow).not.toHaveBeenCalled();
    });
});
