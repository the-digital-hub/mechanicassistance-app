import { asAppRole, isLocksmithProvider, isProviderRole, isProviderUser, isTowProvider, pushViewerRole } from '../activeRole';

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

    it('knows the locksmith provider, by its role or by its local mode', () => {
        expect(isLocksmithProvider({ role: 'locksmith_manager' })).toBe(true);
        expect(isLocksmithProvider({ role: 'user', locksmithMode: true })).toBe(true);
        expect(isLocksmithProvider({ role: 'mechanic', locksmithMode: true })).toBe(true);
        expect(isLocksmithProvider({ role: 'user' })).toBe(false);
        expect(isLocksmithProvider({ role: 'user', locksmithMode: false })).toBe(false);
        expect(isLocksmithProvider(null)).toBe(false);
        // The tow mode is not the locksmith's.
        expect(isLocksmithProvider({ role: 'user', towMode: true })).toBe(false);
        expect(isTowProvider({ role: 'user', locksmithMode: true })).toBe(false);
    });

    it('counts the locksmith as the side that does the work, and reads it as a technician where the app knows two roles', () => {
        expect(isProviderRole('locksmith_manager')).toBe(true);
        expect(isProviderUser({ role: 'user', locksmithMode: true })).toBe(true);
        expect(isProviderUser({ role: 'user' })).toBe(false);
        expect(asAppRole('locksmith_manager')).toBe('mechanic');
    });

    it('reads a push from the provider side for a technician and for the local tow and locksmith modes, and from the owner side otherwise', () => {
        expect(pushViewerRole({ role: 'mechanic' })).toBe('mechanic');
        expect(pushViewerRole({ role: 'towing_manager' })).toBe('mechanic');
        expect(pushViewerRole({ role: 'user', towMode: true })).toBe('mechanic');
        expect(pushViewerRole({ role: 'user', locksmithMode: true })).toBe('mechanic');
        expect(pushViewerRole({ role: 'user' })).toBe('user');
        expect(pushViewerRole(null)).toBe('user');
    });
});
