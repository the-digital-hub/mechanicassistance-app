/**
 * Where each screen of the registration sits, so the badge on top can say "Step 4 of 9". The order mirrors lib/setup-resume.ts:
 *   User:     phone → code → role → basic info → address → vehicle
 *   Mechanic: phone → code → role → basic info → identity → address → ASE → availability → documents
 * The number of steps depends on the role, which is only known once it is chosen (step 3): before that a step shows its number alone.
 * dealer-info and expertise are optional detours, not steps.
 */
export type SetupScreen =
    | 'phone' | 'otp' | 'role' | 'basic-info' | 'identity' | 'address' | 'credentials' | 'availability' | 'legal-documents' | 'vehicle-info';

const USER_FLOW: SetupScreen[] = ['phone', 'otp', 'role', 'basic-info', 'address', 'vehicle-info'];
const MECHANIC_FLOW: SetupScreen[] = ['phone', 'otp', 'role', 'basic-info', 'identity', 'address', 'credentials', 'availability', 'legal-documents'];
/** A locksmith walks the technician's steps without the ASE certification: it is an auto-repair credential, not a locksmith's. */
const LOCKSMITH_FLOW: SetupScreen[] = MECHANIC_FLOW.filter((screen) => screen !== 'credentials');

export type SetupFlowRole = 'user' | 'mechanic' | 'locksmith';

const flowOf = (role: SetupFlowRole | null | undefined): SetupScreen[] => (role === 'mechanic' ? MECHANIC_FLOW : role === 'locksmith' ? LOCKSMITH_FLOW : USER_FLOW);

/** The screens of the registration, in order, for a role (before the role is chosen the owner's shorter flow stands in). */
export function setupFlow(role: SetupFlowRole | null | undefined): SetupScreen[] {
    return flowOf(role);
}

export interface SetupStep {
    n: number;
    /** Undefined while the role (and so the length of the flow) is not known yet. */
    total?: number;
}

export function setupStep(screen: SetupScreen, role: SetupFlowRole | null | undefined): SetupStep | null {
    if (role) {
        const flow = flowOf(role);
        const i = flow.indexOf(screen);
        return i >= 0 ? { n: i + 1, total: flow.length } : null;
    }
    // No role yet: the three first steps are the same for both flows.
    const i = USER_FLOW.indexOf(screen);
    return i >= 0 && i < 3 ? { n: i + 1 } : null;
}
