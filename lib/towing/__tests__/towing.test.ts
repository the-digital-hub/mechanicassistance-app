import type { MarketplaceOffer } from '@/lib/dao/interfaces';
import { buildTowingPayload, emptyDraft, firstIncompleteStep, parseTowingDetails, stepIsValid, TRIAGE_KEYS, type TowingDraft, type TowPlace } from '../draft';
import { canSelectTow, distanceTerms, openOffersByTotal, quoteKind } from '../offers';

const place = (line: string): TowPlace => ({ source: 'search', line, lat: 25.8, lng: -80.3, zip: '33166', city: 'Doral', state: 'FL' });
const answered = (value: boolean) => Object.fromEntries(TRIAGE_KEYS.map((k) => [k, value])) as TowingDraft['triage'];
const complete = (over: Partial<TowingDraft> = {}): TowingDraft => ({
    ...emptyDraft(),
    vehicleId: 'v1',
    vehicleName: '2020 Ford F-150',
    pickup: place('8400 NW 36th St'),
    destination: place('9500 NW 41st St'),
    triage: answered(false),
    ...over,
});

describe('towing draft', () => {
    it('needs a vehicle first, then a future time only when scheduled', () => {
        const now = new Date(2026, 11, 14, 10, 0);
        expect(stepIsValid(1, emptyDraft(), now)).toBe(false);
        expect(stepIsValid(1, { ...emptyDraft(), vehicleId: 'v1' }, now)).toBe(true);
        expect(stepIsValid(2, emptyDraft(), now)).toBe(true); // immediate needs nothing more
        const scheduled = { ...emptyDraft(), vehicleId: 'v1', modality: 'scheduled' as const, date: '2026-12-14' };
        expect(stepIsValid(2, scheduled, now)).toBe(false);
        expect(stepIsValid(2, { ...scheduled, timeMin: 10 * 60 }, now)).toBe(false); // inside the lead time
        expect(stepIsValid(2, { ...scheduled, timeMin: 13 * 60 }, now)).toBe(true);
    });

    it('needs the pickup and the destination, always: "I don\'t know it yet" is not an answer', () => {
        expect(stepIsValid(3, complete({ pickup: null }))).toBe(false);
        expect(stepIsValid(3, complete({ destination: null }))).toBe(false);
        expect(stepIsValid(3, complete({ destination: null, destinationTBD: null }))).toBe(false);
        // A draft saved before the option was removed, still marked "to be agreed", has to pick a destination.
        expect(stepIsValid(3, complete({ destination: null, destinationTBD: true }))).toBe(false);
        expect(stepIsValid(3, complete({ destination: place('9500 NW 41st St') }))).toBe(true);
    });

    it('needs every one of the seven questions answered, never a default', () => {
        const half = { ...answered(true), keysAvailable: null };
        expect(stepIsValid(4, complete({ triage: half }))).toBe(false);
        expect(firstIncompleteStep(complete({ triage: half }))).toBe(4);
        expect(firstIncompleteStep(complete())).toBeNull();
    });

    it('sends exactly the official towingDetails keys, with the destination', () => {
        const payload = buildTowingPayload({ draft: complete({ triage: { ...answered(false), canMove: true } }), userId: 'u1', photos: [], title: 'Towing' });
        expect(payload.assistanceType).toBe('towing');
        expect(payload.date).toBeUndefined();
        expect(payload.towingDetails).toEqual({
            canMove: true, canShiftToNeutral: false, wheelsLocked: false, hasHeightRestriction: false, needsWinch: false, isRolledOver: false, keysAvailable: false,
            destinationTBD: false,
            destinationAddress: '9500 NW 41st St', destinationCity: 'Doral', destinationState: 'FL', destinationZip: '33166', destinationLat: 25.8, destinationLng: -80.3,
        });
    });

    it('sends the destination when it is known, and the date only for a scheduled tow', () => {
        const draft = complete({ modality: 'scheduled', date: '2026-12-15', timeMin: 9 * 60 });
        const payload = buildTowingPayload({ draft, userId: 'u1', photos: [], title: 'Towing', paymentMethodId: 'card1' });
        expect(payload.towingDetails).toMatchObject({ destinationTBD: false, destinationAddress: '9500 NW 41st St', destinationLat: 25.8, destinationLng: -80.3, destinationState: 'FL' });
        expect(typeof payload.date).toBe('string');
        expect(payload.paymentMethodId).toBe('card1');
    });

    it('reads towingDetails as an object or a string, and both spellings of destinationTBD', () => {
        expect(parseTowingDetails('{"canMove":true,"destinationTbd":true}')).toMatchObject({ canMove: true, destinationTBD: true });
        expect(parseTowingDetails({ destinationTBD: false })).toMatchObject({ destinationTBD: false });
        expect(parseTowingDetails('nope')).toBeNull();
    });
});

const offer = (id: string, over: Partial<MarketplaceOffer> = {}): MarketplaceOffer => ({
    id, status: 'submitted', quoteType: 'fixed', customerTotal: { basis: 'price', amount: '150.00', baseAmount: '130.00', fees: '15.00', taxes: '5.00' }, ...over,
});

describe('towing offers', () => {
    it('never lets a quote without a calculated total be selected', () => {
        expect(canSelectTow(offer('a'))).toBe(true);
        expect(canSelectTow(offer('b', { customerTotal: null, price: '99.00' }))).toBe(false);
        expect(canSelectTow(offer('c', { status: 'not_selected' }))).toBe(false);
    });

    it('puts the cheapest total first and quotes without a total last', () => {
        const list = [offer('a'), offer('b', { customerTotal: null }), offer('c', { customerTotal: { basis: 'price', amount: '120.00', baseAmount: '100.00', fees: '15.00', taxes: '5.00' } })];
        expect(openOffersByTotal(list).map((o) => o.id)).toEqual(['c', 'a', 'b']);
    });

    it('reads the quote kind and the distance terms', () => {
        expect(quoteKind(offer('a'))).toBe('fixed');
        const d = offer('d', { quoteType: 'distance_terms', basePrice: '120.00', includedMiles: 10, pricePerAdditionalMile: '5.00' });
        expect(quoteKind(d)).toBe('distance');
        expect(distanceTerms(d)).toEqual({ base: '120.00', includedMiles: 10, perMile: '5.00' });
        expect(distanceTerms(offer('e', { quoteType: 'distance_terms' }))).toBeNull();
    });
});
