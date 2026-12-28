import { setupFlow, setupStep } from '@/lib/setup-steps';

describe('the steps of the registration by role', () => {
    it('gives the technician the ASE certification step', () => {
        expect(setupFlow('mechanic')).toContain('credentials');
    });

    it('takes the ASE certification out of the locksmith: it is an auto-repair credential, not a locksmith one', () => {
        expect(setupFlow('locksmith')).not.toContain('credentials');
        // Everything else of the technician's path stays.
        expect(setupFlow('locksmith')).toEqual(setupFlow('mechanic').filter((screen) => screen !== 'credentials'));
    });

    it('counts the locksmith one step shorter than the technician', () => {
        expect(setupFlow('locksmith').length).toBe(setupFlow('mechanic').length - 1);
        expect(setupStep('availability', 'locksmith')).toEqual({ n: 7, total: 8 });
        expect(setupStep('availability', 'mechanic')).toEqual({ n: 8, total: 9 });
        expect(setupStep('credentials', 'locksmith')).toBeNull();
    });

    it('leaves the owner as it was', () => {
        expect(setupFlow('user')).toEqual(['phone', 'otp', 'role', 'basic-info', 'address', 'vehicle-info']);
    });
});
