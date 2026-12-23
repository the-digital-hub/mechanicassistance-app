import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { upcomingMaintenance } from '../maintenance';

const now = Date.parse('2026-12-05T12:00:00Z');
const item = (title: string, at: string, mileage: number | null, type: VaultItem['type'] = 'service'): VaultItem => ({ id: `${title}-${at}`, type, at, title, mileage });
const kinds = (s: ReturnType<typeof upcomingMaintenance>) => s.map((x) => x.kind);
const get = (s: ReturnType<typeof upcomingMaintenance>, k: string) => s.find((x) => x.kind === k);

describe('upcomingMaintenance', () => {
    it('counts from the last time the job was done', () => {
        const s = upcomingMaintenance({ items: [item('Synthetic Oil & Filter Change', '2026-10-01T00:00:00Z', 40000)], mileage: 45000, now });
        const oil = get(s, 'oil')!;
        expect(oil.dueMiles).toBe(47500);
        expect(oil.milesLeft).toBe(2500);
        expect(oil.estimated).toBe(false);
        expect(oil.state).toBe('later');
    });

    it('is overdue by distance, or by time', () => {
        const byMiles = get(upcomingMaintenance({ items: [item('Oil change', '2026-11-01T00:00:00Z', 40000)], mileage: 48000, now }), 'oil')!;
        expect(byMiles.state).toBe('overdue');
        expect(byMiles.milesLeft).toBe(-500);
        const byTime = get(upcomingMaintenance({ items: [item('Brake fluid flush', '2024-10-01T00:00:00Z', 20000)], mileage: 21000, now }), 'brakeFluid')!;
        expect(byTime.state).toBe('overdue');
        expect(byTime.daysLeft).toBeLessThan(0);
    });

    it('is coming up within a thousand miles', () => {
        const oil = get(upcomingMaintenance({ items: [item('Oil change', '2026-11-20T00:00:00Z', 40000)], mileage: 46800, now }), 'oil')!;
        expect(oil.milesLeft).toBe(700);
        expect(oil.state).toBe('soon');
    });

    it('with no record, estimates the next milestone from the mileage and says so', () => {
        const oil = get(upcomingMaintenance({ items: [], mileage: 15000, now }), 'oil')!;
        expect(oil.estimated).toBe(true);
        // Exactly on a milestone with nothing recorded is not "due now": it points to the next one.
        expect(oil.dueMiles).toBe(22500);
        expect(oil.milesLeft).toBe(7500);
        const rot = get(upcomingMaintenance({ items: [], mileage: 15500, now }), 'rotation')!;
        expect(rot.dueMiles).toBe(18000);
    });

    it('leaves out what cannot be known: jobs by time alone with no record, and everything with no mileage and no record', () => {
        const s = upcomingMaintenance({ items: [], mileage: 15000, now });
        expect(kinds(s)).not.toContain('brakeFluid');
        expect(kinds(s)).not.toContain('battery');
        expect(upcomingMaintenance({ items: [], mileage: null, now })).toEqual([]);
    });

    it('does not take a repair or a similar job for the maintenance', () => {
        const s = upcomingMaintenance({ items: [item('Flat Tire', '2026-11-01T00:00:00Z', 44000), item('Brake fluid flush', '2026-11-01T00:00:00Z', 44000)], mileage: 45000, now });
        // A flat tire is not a rotation; brake fluid is not a brake job.
        expect(get(s, 'rotation')!.estimated).toBe(true);
        expect(get(s, 'brakes')!.estimated).toBe(true);
        expect(get(s, 'brakeFluid')!.estimated).toBe(false);
    });

    it('ignores scans, readings and documents as proof of a job', () => {
        const s = upcomingMaintenance({ items: [item('Oil change', '2026-11-01T00:00:00Z', 44000, 'obd'), item('Oil change', '2026-11-01T00:00:00Z', 44000, 'document')], mileage: 45000, now });
        expect(get(s, 'oil')!.estimated).toBe(true);
    });

    it('lists the overdue first, then the closest', () => {
        const s = upcomingMaintenance({
            items: [item('Oil change', '2026-01-01T00:00:00Z', 30000), item('Tire rotation', '2026-11-01T00:00:00Z', 44000)],
            mileage: 45000,
            now,
        });
        expect(s[0].kind).toBe('oil');
        expect(s[0].state).toBe('overdue');
        const later = s.filter((x) => x.state === 'later');
        const left = later.map((x) => x.milesLeft ?? Infinity);
        expect([...left].sort((a, b) => a - b)).toEqual(left);
    });

    it('reads Spanish titles', () => {
        const s = upcomingMaintenance({ items: [item('Cambio de aceite', '2026-11-01T00:00:00Z', 44000)], mileage: 45000, now });
        expect(get(s, 'oil')!.estimated).toBe(false);
    });
});
