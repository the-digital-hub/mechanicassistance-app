/**
 * Switches for the tow provider's sign-up and operation (the `towing_manager` role). Every one is off in production until it is
 * proven against the real backend, as the 2-dic handoff asks: a screen that depends on something not live yet stays hidden
 * instead of showing a button that fails.
 *
 * Turn one on by changing it here (there is a single environment, prod): the build that carries it is the release.
 */
export const TOWING_FLAGS = {
    /** The role sheet lists "Towing" and a person can enroll as `towing_manager` (`POST /api/roles/self/towing_manager`). */
    ROLE_ENROLLMENT: true,
    /** The enrolled provider can make towing the active role (`POST /api/roles/self/active-role`): backend GAP-TOW-P0-06 / ONB-TOW-P0-2. */
    // Off: on 16-dic the server answers `400 role must be one of: user, mechanic` to `active-role` with `towing_manager` (GAP-TOW-P0-06).
    ROLE_SWITCH: false,
    /** Business profile, insurance policy data and the compliance centre, from the live organization endpoints. */
    ONBOARDING_LIVE: true,
    /** Stripe Connect payout account (optional until the first withdrawal, MA-GLOBAL-PROVIDER-WALLET-001). */
    PAYOUT_SETUP: false,
    /** The tow provider's own dashboard: feed of requests, quoting and availability (MA-719). */
    PROVIDER_OPERATION: true,
    /**
     * Files for W-9, licences and insurance certificates: off until the backend runs with private document storage and malware
     * scanning (`PROTECT_DOCUMENT_FILES=true`). Only the policy's data is collected meanwhile.
     */
    PRIVATE_DOC_UPLOAD: false,
} as const;

export type TowingFlag = keyof typeof TOWING_FLAGS;
