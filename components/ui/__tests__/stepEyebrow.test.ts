import { stepEyebrow } from '../RequestSteps';

// The translator of the test echoes the values it is given, so the badge shows exactly what the screen asks for.
const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${o.n}/${o.total}:${o.name}` : key);

describe('stepEyebrow', () => {
    it('says the place of the step in its flow, "x/x", instead of a line of dots', () => {
        expect(stepEyebrow(t, 'immediate', 'vehicle')).toBe('REQUESTSTEPS.EYEBROW:1/6:REQUESTSTEPS.VEHICLE');
        expect(stepEyebrow(t, undefined, 'confirm')).toBe('REQUESTSTEPS.EYEBROW:6/6:REQUESTSTEPS.CONFIRM');
    });

    it('counts the five steps of the video call flow', () => {
        expect(stepEyebrow(t, 'videocall', 'when')).toBe('REQUESTSTEPS.EYEBROW:5/5:REQUESTSTEPS.WHEN');
    });
});
