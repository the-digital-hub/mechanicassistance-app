const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
    },
}));
const mockList = jest.fn();
jest.mock('@/lib/dao/EarningsDAO', () => ({ earningsDAO: { list: (...a: unknown[]) => mockList(...a) } }));

import { hasNewPayment, markPaymentsSeen } from '../newPayments';

const earnings = (...createdAt: string[]) => ({ items: createdAt.map((c, i) => ({ id: String(i), createdAt: c })) });

describe('the new payment badge of the Wallet', () => {
    beforeEach(() => { Object.keys(mockStore).forEach((k) => delete mockStore[k]); mockList.mockReset(); });

    it('does not light up for what already exists the first time', async () => {
        mockList.mockResolvedValue(earnings('2026-12-01T10:00:00Z'));
        expect(await hasNewPayment('u1')).toBe(false);
    });

    it('lights up when a newer payment arrives, and goes away once the Wallet is opened', async () => {
        mockList.mockResolvedValue(earnings('2026-12-01T10:00:00Z'));
        await hasNewPayment('u1');
        mockList.mockResolvedValue(earnings('2026-12-01T10:00:00Z', '2026-12-02T09:00:00Z'));
        expect(await hasNewPayment('u1')).toBe(true);
        await markPaymentsSeen('u1');
        expect(await hasNewPayment('u1')).toBe(false);
    });

    it('stays quiet when billing cannot be reached or there are no payments', async () => {
        mockList.mockRejectedValue(new Error('offline'));
        expect(await hasNewPayment('u1')).toBe(false);
        mockList.mockResolvedValue(earnings());
        expect(await hasNewPayment('u1')).toBe(false);
    });

    it('is kept per person', async () => {
        mockList.mockResolvedValue(earnings('2026-12-01T10:00:00Z'));
        await hasNewPayment('u1');
        mockList.mockResolvedValue(earnings('2026-12-01T10:00:00Z', '2026-12-02T09:00:00Z'));
        expect(await hasNewPayment('u2')).toBe(false);
    });
});
