import { defaultWalletRole, earningKind, filterByWalletRole, hasBothProviderRoles, summarizeEarnings } from '../walletRole';

const row = (id: string, type: string | null, net = '10.00', status: 'pending' | 'ready' | 'settled' | 'void' = 'ready') => ({
    id,
    netAmount: net,
    status,
    currency: 'usd',
    job: type ? { assistanceType: type } : null,
});

describe('wallet roles', () => {
    it('tells a tow earning from a technician one by the request behind it', () => {
        expect(earningKind(row('a', 'towing'))).toBe('towing');
        expect(earningKind(row('b', 'diagnostic'))).toBe('technician');
        expect(earningKind(row('c', 'scheduled'))).toBe('technician');
    });

    it('claims nothing about an earning whose request could not be read', () => {
        expect(earningKind(row('a', null))).toBeNull();
    });

    it('filters by role, and "all" keeps everything including the unknown ones', () => {
        const rows = [row('t', 'towing'), row('m', 'diagnostic'), row('u', null)];
        expect(filterByWalletRole(rows, 'towing').map((r) => r.id)).toEqual(['t']);
        expect(filterByWalletRole(rows, 'technician').map((r) => r.id)).toEqual(['m']);
        expect(filterByWalletRole(rows, 'all').map((r) => r.id)).toEqual(['t', 'm', 'u']);
    });

    it('opens on the tows in the tow mode, on the technician\'s for an account with both, and on everything otherwise', () => {
        expect(defaultWalletRole({ role: 'mechanic', towMode: true, roles: ['mechanic', 'towing_manager'] })).toBe('towing');
        expect(defaultWalletRole({ role: 'towing_manager' })).toBe('towing');
        expect(defaultWalletRole({ role: 'mechanic', roles: ['mechanic', 'towing_manager'] })).toBe('technician');
        expect(defaultWalletRole({ role: 'mechanic', roles: ['mechanic'] })).toBe('all');
        expect(defaultWalletRole(null)).toBe('all');
    });

    it('offers the filter only to an account that has both roles', () => {
        expect(hasBothProviderRoles({ roles: ['mechanic', 'towing_manager'] })).toBe(true);
        expect(hasBothProviderRoles({ roles: ['mechanic'] })).toBe(false);
        expect(hasBothProviderRoles({ roles: ['towing_manager'] })).toBe(false);
        expect(hasBothProviderRoles(undefined)).toBe(false);
    });
});

describe('summarizeEarnings', () => {
    it('sums what is pending, ready and paid out, and leaves the voided ones out', () => {
        const items = [
            row('1', 'towing', '100.00', 'pending'),
            row('2', 'towing', '50.50', 'ready'),
            row('3', 'towing', '25.25', 'settled'),
            row('4', 'towing', '999.00', 'void'),
        ];
        expect(summarizeEarnings(items)).toEqual({
            totalEarned: '175.75',
            pendingNet: '100.00',
            pendingCount: 1,
            readyNet: '50.50',
            readyCount: 1,
            paidOut: '25.25',
            payoutsCount: 0,
            currency: 'usd',
        });
    });

    it('is all zeros for no earnings', () => {
        expect(summarizeEarnings([])).toMatchObject({ totalEarned: '0.00', pendingNet: '0.00', readyNet: '0.00', paidOut: '0.00', currency: 'usd' });
    });

    it('ignores an amount that is not a number', () => {
        expect(summarizeEarnings([row('1', 'towing', 'oops', 'ready')]).totalEarned).toBe('0.00');
    });
});
