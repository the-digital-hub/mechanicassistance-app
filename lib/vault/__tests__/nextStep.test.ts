import type { VaultDocument, VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { nextSteps } from '@/lib/vault/nextStep';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const item = (id: string, type: VaultItem['type'], at: string, codes?: string[]): VaultItem => ({ id, type, at, details: codes ? { codes } : null });
const doc = (id: string, kind: VaultDocument['kind'], expiresAt: string | null, title = 'Doc'): VaultDocument => ({ id, kind, title, expiresAt });
const kinds = (steps: ReturnType<typeof nextSteps>) => steps.map((s) => s.kind);

describe('nextSteps', () => {
    const recentService = item('s', 'service', '2026-11-01T00:00:00Z');
    const insurance = doc('i', 'insurance', '2027-06-01T00:00:00Z');

    it('always offers a video call and a scheduled service first, even with nothing else to say', () => {
        const steps = nextSteps({ items: [recentService], docs: [insurance], lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW });
        expect(steps).toEqual([{ kind: 'video' }, { kind: 'schedule', lastServiceAt: '2026-11-01T00:00:00Z' }]);
    });
    it('says why when the history does: a recent scan with codes, a service that is due', () => {
        const items = [item('o', 'obd', '2026-11-19T00:00:00Z', ['P0030', 'P0053']), item('s', 'service', '2026-04-01T00:00:00Z')];
        const steps = nextSteps({ items, docs: [insurance], lastServiceAt: '2026-04-01T00:00:00Z', recallCount: 3, now: NOW });
        expect(kinds(steps)).toEqual(['obd', 'due', 'recalls']);
        expect(steps[0]).toEqual({ kind: 'obd', count: 2 });
        expect(steps[1]).toEqual({ kind: 'due', months: 8 });
    });
    it('ignores an old scan', () => {
        const items = [item('o', 'obd', '2026-05-01T00:00:00Z', ['P0030']), recentService];
        expect(kinds(nextSteps({ items, docs: [insurance], lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW }))).toEqual(['video', 'schedule']);
    });
    it('adds the document closest to its expiry, expired ones included, after the two requests', () => {
        const docs = [insurance, doc('r', 'registration', '2026-12-20T00:00:00Z', 'Registration'), doc('x', 'invoice', '2026-12-01T00:00:00Z', 'Old invoice')];
        const steps = nextSteps({ items: [recentService], docs, lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW });
        expect(kinds(steps)).toEqual(['video', 'schedule', 'docExpiring']);
        expect(steps[2]).toEqual({ kind: 'docExpiring', title: 'Old invoice', days: 3, expired: true });
    });
    it('asks for the insurance when there is none, and invites to start when there is no history', () => {
        expect(kinds(nextSteps({ items: [recentService], docs: [], lastServiceAt: '2026-11-01T00:00:00Z', recallCount: 0, now: NOW }))).toEqual(['video', 'schedule', 'noInsurance']);
        const empty = nextSteps({ items: [], docs: [], lastServiceAt: null, recallCount: 0, now: NOW });
        expect(empty).toEqual([{ kind: 'video' }, { kind: 'schedule', lastServiceAt: null }, { kind: 'empty' }]);
    });
    it('shows at most five', () => {
        const items = [item('o', 'obd', '2026-11-19T00:00:00Z', ['P0030']), item('s', 'service', '2026-04-01T00:00:00Z')];
        const docs = [doc('r', 'registration', '2026-12-20T00:00:00Z')];
        expect(nextSteps({ items, docs, lastServiceAt: '2026-04-01T00:00:00Z', recallCount: 2, now: NOW })).toHaveLength(5);
    });
});

describe('nextSteps: a usual job with no record', () => {
    const { nextSteps } = require('../nextStep');
    const now = Date.parse('2026-12-05T12:00:00Z');
    const service = { id: 's', type: 'service', at: '2026-11-01T00:00:00Z', title: 'Brake Inspection', mileage: 40000 };
    const step = (kind: string, estimated: boolean) => ({ kind, estimated });

    it('asks for the tires first, then the oil, then the brakes', () => {
        const all = [step('oil', true), step('rotation', true), step('brakes', true)];
        expect(nextSteps({ items: [service], lastServiceAt: service.at, recallCount: 0, maintenance: all, now }).find((s: { kind: string }) => s.kind === 'noRecord')).toEqual({ kind: 'noRecord', what: 'rotation' });
        const noTires = [step('oil', true), step('rotation', false), step('brakes', true)];
        expect(nextSteps({ items: [service], lastServiceAt: service.at, recallCount: 0, maintenance: noTires, now }).find((s: { kind: string }) => s.kind === 'noRecord')).toEqual({ kind: 'noRecord', what: 'oil' });
    });

    it('is not asked when they are all loaded, or when there is no history at all (the empty tip asks for everything)', () => {
        const loaded = [step('oil', false), step('rotation', false), step('brakes', false)];
        expect(nextSteps({ items: [service], lastServiceAt: service.at, recallCount: 0, maintenance: loaded, now }).some((s: { kind: string }) => s.kind === 'noRecord')).toBe(false);
        const none = nextSteps({ items: [], lastServiceAt: null, recallCount: 0, maintenance: [step('rotation', true)], now });
        expect(none.some((s: { kind: string }) => s.kind === 'noRecord')).toBe(false);
        expect(none.some((s: { kind: string }) => s.kind === 'empty')).toBe(true);
    });
});

describe('nextSteps: a vehicle with no tire size', () => {
    const { nextSteps } = require('../nextStep');
    const now = Date.parse('2026-12-05T12:00:00Z');
    it('asks for the tire size when it is missing, and not when it is there', () => {
        const some = nextSteps({ items: [], lastServiceAt: null, recallCount: 0, tiresMissing: true, now });
        expect(some.some((s: { kind: string }) => s.kind === 'tireSize')).toBe(true);
        const none = nextSteps({ items: [], lastServiceAt: null, recallCount: 0, tiresMissing: false, now });
        expect(none.some((s: { kind: string }) => s.kind === 'tireSize')).toBe(false);
    });
});
