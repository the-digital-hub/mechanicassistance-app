import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { nextStep } from '@/lib/vault/nextStep';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const item = (id: string, type: VaultItem['type'], at: string, codes?: string[]): VaultItem => ({ id, type, at, details: codes ? { codes } : null });

describe('nextStep', () => {
    it('suggests a diagnostic when a recent scan read codes', () => {
        const items = [item('o', 'obd', '2026-11-19T00:00:00Z', ['P0030', 'P0053']), item('s', 'service', '2026-11-01T00:00:00Z')];
        expect(nextStep({ items, lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 3, now: NOW })).toEqual({ kind: 'obd', count: 2 });
    });
    it('ignores an old scan', () => {
        const items = [item('o', 'obd', '2026-05-01T00:00:00Z', ['P0030']), item('s', 'service', '2026-11-01T00:00:00Z')];
        expect(nextStep({ items, lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW }).kind).toBe('ok');
    });
    it('suggests a check-up after six months without service', () => {
        expect(nextStep({ items: [item('s', 'service', '2026-04-01T00:00:00Z')], lastServiceAt: '2026-04-01T00:00:00Z', recallCount: 0, now: NOW })).toEqual({ kind: 'due', months: 8 });
    });
    it('falls back to the recalls, then to "ok"', () => {
        const items = [item('s', 'service', '2026-11-01T00:00:00Z')];
        expect(nextStep({ items, lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 12, now: NOW })).toEqual({ kind: 'recalls', count: 12 });
        expect(nextStep({ items, lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW }).kind).toBe('ok');
    });
    it('invites to start the history when there is none', () => {
        expect(nextStep({ items: [], lastServiceAt: null, recallCount: 0, now: NOW })).toEqual({ kind: 'empty' });
    });
});
