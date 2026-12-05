import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { countByType, dropRepeatedMileage, formatDay, paginate, documentExpiry, filterItems, mergePages, normalizeSummary, parseCostCents, parseMileage, toDay } from '@/lib/vault/history';

const item = (id: string, type: VaultItem['type'], at: string, mileage?: number): VaultItem => ({ id, type, at, mileage });

describe('normalizeSummary', () => {
    it('reads the usual key spellings', () => {
        expect(normalizeSummary({ servicesCompleted: 7, currentMileage: 42300, lastServiceAt: '2026-11-12T00:00:00Z' })).toEqual({ services: 7, mileage: 42300, lastServiceAt: '2026-11-12T00:00:00Z' });
    });
    it('falls back to the loaded items, and to null when there is nothing', () => {
        const items = [item('a', 'service', '2026-11-12'), item('b', 'mileage', '2026-10-28', 41200), item('c', 'service', '2026-06-18')];
        expect(normalizeSummary(null, items)).toEqual({ services: 2, mileage: 41200, lastServiceAt: '2026-11-12' });
        expect(normalizeSummary(undefined)).toEqual({ services: null, mileage: null, lastServiceAt: null });
    });
});

describe('filters and merging', () => {
    const items = [item('a', 'service', '2026-11-12'), item('b', 'obd', '2026-10-30'), item('c', 'manual', '2026-08-04')];
    it('filters by type and counts', () => {
        expect(filterItems(items, 'all')).toHaveLength(3);
        expect(filterItems(items, 'obd').map((i) => i.id)).toEqual(['b']);
        expect(countByType(items)).toEqual({ service: 1, mileage: 0, obd: 1, manual: 1, document: 0 });
    });
    it('merges an older page without repeats, newest first', () => {
        const merged = mergePages(items, [item('c', 'manual', '2026-08-04'), item('d', 'service', '2026-06-18')]);
        expect(merged.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
    });
});

describe('documentExpiry', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    it('classifies by days left', () => {
        expect(documentExpiry({ expiresAt: null }, now)).toEqual({ state: 'none' });
        expect(documentExpiry({ expiresAt: '2027-03-03T00:00:00Z' }, now).state).toBe('valid');
        expect(documentExpiry({ expiresAt: '2026-12-20T00:00:00Z' }, now)).toEqual({ state: 'soon', days: 16 });
        expect(documentExpiry({ expiresAt: '2026-12-01T00:00:00Z' }, now).state).toBe('expired');
    });
});

describe('input parsing', () => {
    it('turns what is typed into numbers', () => {
        expect(parseCostCents('$240.50')).toBe(24050);
        expect(parseCostCents('60,5')).toBe(6050);
        expect(parseCostCents('')).toBeNull();
        expect(parseMileage('42,300 mi')).toBe(42300);
        expect(parseMileage('abc')).toBeNull();
        expect(toDay(new Date(2026, 10, 2))).toBe('2026-11-02');
    });
});

describe('dropRepeatedMileage', () => {
    it('keeps the first reading of each value and leaves other types alone', () => {
        const items = [
            item('m4', 'mileage', '2026-12-04', 15000),
            item('s1', 'service', '2026-12-04', 15000),
            item('m3', 'mileage', '2026-11-30', 15000),
            item('m2', 'mileage', '2026-11-21', 12000),
            item('m1', 'mileage', '2026-11-01', 12000),
        ];
        expect(dropRepeatedMileage(items).map((i) => i.id)).toEqual(['s1', 'm3', 'm1']);
    });
});

describe('formatDay', () => {
    it('shows the calendar day as written, in the given language', () => {
        expect(formatDay('2026-08-25', 'en')).toBe('Aug 25, 2026');
        expect(formatDay('2026-08-25T00:00:00.000Z', 'en')).toBe('Aug 25, 2026');
        expect(formatDay('2026-08-25', 'es')).toMatch(/25/);
    });
    it('is null for anything else', () => {
        expect(formatDay(null, 'en')).toBeNull();
        expect(formatDay('28/11/2023', 'en')).toBeNull();
    });
});

describe('paginate', () => {
    const list = Array.from({ length: 19 }, (_, i) => i + 1);
    it('slices ten at a time and says where it is', () => {
        const first = paginate(list, 0, 10);
        expect(first).toMatchObject({ page: 0, pages: 2, from: 1, to: 10, total: 19 });
        expect(first.items).toHaveLength(10);
        const last = paginate(list, 1, 10);
        expect(last).toMatchObject({ page: 1, from: 11, to: 19 });
        expect(last.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19]);
    });
    it('clamps the page and copes with an empty list', () => {
        expect(paginate(list, 9, 10).page).toBe(1);
        expect(paginate(list, -3, 10).page).toBe(0);
        expect(paginate([], 0, 10)).toMatchObject({ pages: 1, from: 0, to: 0, total: 0 });
    });
});
