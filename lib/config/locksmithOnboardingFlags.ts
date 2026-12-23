/**
 * Switches for the locksmith provider's sign-up (the `locksmith_manager` role, MA-726). Off in production until it is proven against the
 * real backend, like the tow ones: a screen that depends on something not live yet stays hidden instead of showing a button that fails.
 *
 * Turn one on by changing it here (there is a single environment, prod): the build that carries it is the release.
 */
export const LOCKSMITH_FLAGS = {
    /** The role sheet lists "Locksmith" and a person can enroll as `locksmith_manager` (`POST /api/roles/self/locksmith_manager`). */
    ROLE_ENROLLMENT: false,
} as const;

export type LocksmithFlag = keyof typeof LOCKSMITH_FLAGS;
