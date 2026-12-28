jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }));
jest.mock('@/components/icons/TowTruck', () => ({ TowTruckIcon: 'TowTruckIcon' }));
jest.mock('@/components/dashboard/OwnerHomeBlocks', () => ({ OwnerSheet: 'OwnerSheet' }));

const flags = jest.requireActual('@/lib/config/locksmithOnboardingFlags') as { LOCKSMITH_FLAGS: { ROLE_ENROLLMENT: boolean } };

describe('the role sheet and the locksmith enrollment flag', () => {
    const ids = (held: string[] = []) => {
        jest.resetModules();
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('../SwitchRoleSheet') as typeof import('../SwitchRoleSheet')).visibleSheetRoles(held).map((r) => r.id);
    };

    it('lists the "coming soon" locksmith while its enrollment is off, as it always did', () => {
        expect(flags.LOCKSMITH_FLAGS.ROLE_ENROLLMENT).toBe(false);
        const roles = ids();
        expect(roles).toContain('locksmith_technician');
        expect(roles).not.toContain('locksmith_manager');
    });

    it('lists the real locksmith role, and not the old one, once it is on', () => {
        jest.doMock('@/lib/config/locksmithOnboardingFlags', () => ({ LOCKSMITH_FLAGS: { ROLE_ENROLLMENT: true } }));
        const roles = ids();
        expect(roles).toContain('locksmith_manager');
        expect(roles).not.toContain('locksmith_technician');
        jest.dontMock('@/lib/config/locksmithOnboardingFlags');
    });

    it('shows the role an account already holds even with the enrollment off: the flag decides who signs up, not who uses what they have', () => {
        expect(flags.LOCKSMITH_FLAGS.ROLE_ENROLLMENT).toBe(false);
        const roles = ids(['user', 'locksmith_manager']);
        expect(roles).toContain('locksmith_manager');
        expect(roles).not.toContain('locksmith_technician');
    });
});
