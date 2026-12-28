import type { AssistanceTypeCatalogItem } from '@/lib/dao/interfaces';
import { modesFor } from '@/lib/scheduled/draft';
import { tireServices, TIRE_SERVICES } from '@/lib/tires/catalog';
import { buildTirePayload, emptyTireDraft, firstIncompleteTireStep, type TireDraft } from '@/lib/tires/draft';
import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';

const now = new Date(2026, 11, 23, 9, 0);
const ready = (p: Partial<TireDraft> = {}): TireDraft => ({
    ...emptyTireDraft(),
    vehicleId: 'v1',
    vehicleName: '2022 BMW X5',
    services: ['new_tire_sale', 'wheel_balancing'],
    frontSize: '275/40 r21',
    rearSize: '315/35R21',
    wheels: ['front_left', 'front_right'],
    mode: 'workshop',
    location: { source: 'current', label: '', line: '1 Main St', lat: 25.7, lng: -80.2, zip: '33131' },
    date: '2026-12-24',
    fromMin: 9 * 60,
    toMin: 13 * 60,
    ...p,
});
const payload = (p: Partial<TireDraft> = {}) => buildTirePayload({ draft: ready(p), userId: 'u1', serviceNames: ['New tires', 'Balancing'], photos: [] });

describe('Tire Center request', () => {
    it('has the 13 services of phase 1, each named in both languages', () => {
        expect(TIRE_SERVICES).toHaveLength(13);
        for (const s of TIRE_SERVICES) {
            expect(en.tires.catalog).toHaveProperty(s.code);
            expect(es.tires.catalog).toHaveProperty(s.code);
        }
    });

    it('keeps an alignment at the Tire Center', () => {
        const named = tireServices(['wheel_alignment', 'tire_rotation']).map((s) => ({ ...s, name: s.code }));
        expect(modesFor(named).allowed).toEqual(['workshop']);
    });

    it('asks for the wheels only when a tire is sold or damaged', () => {
        expect(firstIncompleteTireStep(ready(), now)).toBeNull();
        expect(firstIncompleteTireStep(ready({ wheels: [] }), now)).toBe(3);
        expect(firstIncompleteTireStep(ready({ wheels: [], wheelsUnknown: true }), now)).toBeNull();
        expect(firstIncompleteTireStep(ready({ wheels: [], services: ['tire_rotation'] }), now)).toBeNull();
        expect(firstIncompleteTireStep(ready({ frontSize: 'big' }), now)).toBe(3);
        expect(firstIncompleteTireStep(ready({ location: null }), now)).toBe(4);
        expect(firstIncompleteTireStep(ready({ date: '' }), now)).toBe(5);
    });

    it('sends the 2.2.0 contract as a scheduled request', () => {
        const body = payload();
        expect(body).toMatchObject({ assistanceType: 'tires', type: 'tires', modality: 'scheduled_in_shop', scheduledDateStart: '2026-12-24', scheduledTimeEnd: '13:00' });
        expect(body.tireDetails).toMatchObject({ schemaVersion: '2.2.0', serviceModality: 'scheduled', frontTireSize: '275/40R21', tireQuantity: 2, conditionPreference: 'not_sure', vehicleMobility: null });
        expect(body).not.toHaveProperty('startNow');
        expect(payload({ mode: 'onsite' }).modality).toBe('scheduled_mobile');
    });

    it('never guesses a size the owner does not know', () => {
        expect(payload({ sizesUnknown: true }).tireDetails).toMatchObject({ frontTireSize: null, rearTireSize: null, tireSizesUnknown: true });
    });
});

describe('Tire Center flag', () => {
    const item = { id: 't', name: 'Tire Assistance', code: 'tires', path: '/request-assistance/select-vehicle' } as AssistanceTypeCatalogItem;
    const route = (flag: string) => {
        process.env.EXPO_PUBLIC_TIRE_CENTER = flag;
        let result: unknown;
        jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            result = require('@/lib/assistance-types').assistanceTypeRoute(item);
        });
        return result;
    };

    it('is closed by default, even when the catalog points at the generic flow', () => {
        expect(route('')).toBeUndefined();
        expect(route('1')).toMatchObject({ pathname: '/request-assistance/tires' });
    });
});
