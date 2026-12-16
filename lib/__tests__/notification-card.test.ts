import { cardFromPushData, parseCard } from '../notifications/card';

describe('parseCard', () => {
    it('reads a main-flow card from the inbox', () => {
        expect(parseCard({ stage: 'arrived', tone: 'progress', step: 3, steps: 5 })).toEqual({
            stage: 'arrived',
            tone: 'progress',
            step: 3,
            steps: 5,
        });
    });

    it('reads a card without steps', () => {
        expect(parseCard({ stage: 'parts_requested', tone: 'action' })).toEqual({
            stage: 'parts_requested',
            tone: 'action',
        });
    });

    it('draws a stage it has never seen as long as the tone is known', () => {
        expect(parseCard({ stage: 'brand_new_stage', tone: 'info' })).toEqual({
            stage: 'brand_new_stage',
            tone: 'info',
        });
    });

    it('gives no card when there is none, or the tone or stage is unusable', () => {
        expect(parseCard(undefined)).toBeUndefined();
        expect(parseCard(null)).toBeUndefined();
        expect(parseCard({ stage: 'arrived', tone: 'purple' })).toBeUndefined();
        expect(parseCard({ stage: 'arrived' })).toBeUndefined();
        expect(parseCard({ tone: 'info' })).toBeUndefined();
        expect(parseCard({ stage: '', tone: 'info' })).toBeUndefined();
        expect(parseCard({ stage: 7, tone: 'info' })).toBeUndefined();
    });

    it('drops steps that make no sense but keeps the card', () => {
        const base = { stage: 'started', tone: 'progress' as const };
        expect(parseCard({ ...base, step: 6, steps: 5 })).toEqual(base);
        expect(parseCard({ ...base, step: 0, steps: 5 })).toEqual(base);
        expect(parseCard({ ...base, step: 2 })).toEqual(base);
        expect(parseCard({ ...base, steps: 5 })).toEqual(base);
        expect(parseCard({ ...base, step: 2, steps: 99 })).toEqual(base);
        expect(parseCard({ ...base, step: 1.5, steps: 5 })).toEqual(base);
    });
});

describe('cardFromPushData', () => {
    it('reads the text values of a push and turns steps into numbers', () => {
        expect(
            cardFromPushData({ kind: 'request_status', cardStage: 'en_route', cardTone: 'progress', cardStep: '2', cardSteps: '5' }),
        ).toEqual({ stage: 'en_route', tone: 'progress', step: 2, steps: 5 });
    });

    it('gives no card for a push without one', () => {
        expect(cardFromPushData({ kind: 'chat' })).toBeUndefined();
        expect(cardFromPushData(undefined)).toBeUndefined();
    });

    it('ignores text that is not a whole number', () => {
        expect(cardFromPushData({ cardStage: 'arrived', cardTone: 'progress', cardStep: 'x', cardSteps: '5' })).toEqual({
            stage: 'arrived',
            tone: 'progress',
        });
    });
});
