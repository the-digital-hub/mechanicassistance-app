import { asAppRole, isProviderRole, isTowProvider } from '../activeRole';

describe('active role helpers', () => {
    it('knows the tow provider', () => {
        expect(isTowProvider({ role: 'towing_manager' })).toBe(true);
        expect(isTowProvider({ role: 'mechanic' })).toBe(false);
        expect(isTowProvider({ role: 'user' })).toBe(false);
        expect(isTowProvider(null)).toBe(false);
        expect(isTowProvider(undefined)).toBe(false);
    });

    it('counts the technician and the tow provider as the side that does the work', () => {
        expect(isProviderRole('mechanic')).toBe(true);
        expect(isProviderRole('towing_manager')).toBe(true);
        expect(isProviderRole('user')).toBe(false);
        expect(isProviderRole(undefined)).toBe(false);
    });

    it('reads the tow provider as a technician where the app only knows two roles', () => {
        expect(asAppRole('towing_manager')).toBe('mechanic');
        expect(asAppRole('mechanic')).toBe('mechanic');
        expect(asAppRole('user')).toBe('user');
        expect(asAppRole(undefined)).toBeUndefined();
        expect(asAppRole(null)).toBeUndefined();
    });
});
