import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';

/** How many steps the tow provider's setup has, read from the same list as the setup screens, so the "STEP 1/4" of a shared screen agrees with them. */
export function useSetupTotal(): number {
    const { snapshot } = useTowingOnboarding();
    return setupStepKeys(snapshot).length;
}
