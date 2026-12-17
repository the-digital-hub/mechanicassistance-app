import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';

/**
 * The tow provider's dashboard is on with its flag, and always in a development build so it can be tried before the flag is turned on
 * (the same rule the policy upload uses). Production builds show it only once `PROVIDER_OPERATION` is true.
 */
export const TOWING_OPERATION_ON: boolean = TOWING_FLAGS.PROVIDER_OPERATION || __DEV__;
