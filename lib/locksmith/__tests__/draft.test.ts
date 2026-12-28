jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));

import {
    buildLocksmithDetails,
    buildLocksmithPayload,
    emptyDraft,
    firstIncompleteStep,
    isLocksmithRequest,
    LIFE_RISK_SITUATIONS,
    LOCKSMITH_SITUATIONS,
    OWNERSHIP_PROOF_NOTE,
    stepIsValid,
    type LocksmithDraft,
} from '../draft';

const PLACE = { source: 'search' as const, line: '123 Main St, Miami, FL 33130', lat: 25.76, lng: -80.19, zip: '33130', city: 'Miami', state: 'FL' };

const complete = (): LocksmithDraft => ({
    ...emptyDraft(),
    vehicleId: 'v1',
    vehicleName: '2020 Honda Civic',
    situation: 'all_keys_lost',
    lifeRisk: false,
    pickup: PLACE,
    proofConfirmed: true,
});

describe('locksmith draft', () => {
    it('has the seven situations the backend accepts, and only those', () => {
        expect(LOCKSMITH_SITUATIONS).toEqual(['locked_inside', 'all_keys_lost', 'key_not_working', 'broken_stuck_key', 'door_trunk_stuck', 'copy_replacement', 'other']);
    });

    it('asks the safety question only where someone can be trapped', () => {
        expect(LIFE_RISK_SITUATIONS).toEqual(['locked_inside', 'door_trunk_stuck']);
    });

    it('requires, step by step, the vehicle, the situation with its answer, the place and the proof of ownership', () => {
        const now = new Date('2026-12-16T12:00:00');
        const d = emptyDraft();
        expect(stepIsValid(1, d, now)).toBe(false);
        expect(stepIsValid(2, d, now)).toBe(true); // immediate by default
        expect(stepIsValid(3, d, now)).toBe(false);
        expect(stepIsValid(3, { ...d, situation: 'locked_inside' }, now)).toBe(false); // the safety question is not answered
        expect(stepIsValid(3, { ...d, situation: 'locked_inside', lifeRisk: false }, now)).toBe(true);
        expect(stepIsValid(4, d, now)).toBe(false);
        expect(stepIsValid(4, { ...d, pickup: PLACE }, now)).toBe(true);
        expect(stepIsValid(5, d, now)).toBe(false);
        expect(stepIsValid(5, { ...d, proofConfirmed: true }, now)).toBe(true);
        expect(stepIsValid(6, d, now)).toBe(true);
    });

    it('needs a day and a time that has not passed for a scheduled request', () => {
        const now = new Date('2026-12-16T12:00:00');
        expect(stepIsValid(2, { ...emptyDraft(), modality: 'scheduled' }, now)).toBe(false);
        expect(stepIsValid(2, { ...emptyDraft(), modality: 'scheduled', date: '2026-12-18', timeMin: 9 * 60 }, now)).toBe(true);
    });

    it('finds the first incomplete step, or none when the request is complete', () => {
        expect(firstIncompleteStep(emptyDraft())).toBe(1);
        expect(firstIncompleteStep({ ...complete(), situation: null })).toBe(3);
        expect(firstIncompleteStep({ ...complete(), pickup: null })).toBe(4);
        expect(firstIncompleteStep({ ...complete(), proofConfirmed: false })).toBe(5);
        expect(firstIncompleteStep(complete())).toBeNull();
    });

    it('sends exactly the keys of locksmithDetails', () => {
        expect(buildLocksmithDetails({ ...complete(), situation: 'locked_inside', lifeRisk: true })).toEqual({ situation: 'locked_inside', lifeRiskDetected: true });
        expect(buildLocksmithDetails(complete())).toEqual({ situation: 'all_keys_lost', lifeRiskDetected: false });
    });

    it('builds a locksmith request without a price, with its details and the place', () => {
        const payload = buildLocksmithPayload({ draft: { ...complete(), notes: ' smart key ', mileage: '41,000' }, userId: 'u1', photos: [], title: 'Locksmith' });
        expect(payload).toMatchObject({
            userId: 'u1',
            type: 'locksmith',
            assistanceType: 'locksmith',
            status: 'pending',
            vehicleId: 'v1',
            car: '2020 Honda Civic',
            address: PLACE.line,
            locationLat: 25.76,
            locationLng: -80.19,
            zip: '33130',
            notes: 'smart key',
            locksmithDetails: { situation: 'all_keys_lost', lifeRiskDetected: false },
        });
        expect(payload.date).toBeUndefined();
        expect(payload.towingDetails).toBeUndefined();
    });

    it('sends the date of a scheduled request and keeps the proof of ownership tagged', () => {
        const payload = buildLocksmithPayload({
            draft: { ...complete(), modality: 'scheduled', date: '2026-12-18', timeMin: 9 * 60 },
            userId: 'u1',
            photos: [{ url: 'https://x/lock.jpg', type: 'photo' }, { url: 'https://x/registration.jpg', type: 'photo', note: OWNERSHIP_PROOF_NOTE }],
            paymentMethodId: 'card1',
            title: 'Locksmith',
        });
        expect(typeof payload.date).toBe('string');
        expect(payload.paymentMethodId).toBe('card1');
        expect(payload.photos).toEqual([{ url: 'https://x/lock.jpg', type: 'photo' }, { url: 'https://x/registration.jpg', type: 'photo', note: 'ownership_proof' }]);
    });

    it('recognizes a locksmith request by either field', () => {
        expect(isLocksmithRequest({ assistanceType: 'locksmith' })).toBe(true);
        expect(isLocksmithRequest({ type: 'locksmith' })).toBe(true);
        expect(isLocksmithRequest({ type: 'towing' })).toBe(false);
        expect(isLocksmithRequest(null)).toBe(false);
    });
});
