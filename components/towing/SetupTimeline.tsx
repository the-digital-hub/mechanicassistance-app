import React from 'react';
import { useTranslation } from 'react-i18next';

import { Timeline } from '@/components/ui/RequestSteps';
import { setupStepKeys, type SetupStepKey } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';

/**
 * The tow provider's setup as the horizontal line of steps, for a screen that is one of them but is not built for them alone (the identity
 * check is shared with every role). Reads the same list as the setup screens, so the dots and the numbers agree.
 */
export function SetupTimeline({ current }: { current: SetupStepKey }) {
    const { t } = useTranslation();
    const { snapshot } = useTowingOnboarding();
    const keys = setupStepKeys(snapshot);
    return <Timeline steps={keys.map((key) => ({ key, label: t(`towingOnboarding.steps.${key}.title`) }))} current={Math.max(0, keys.indexOf(current))} gap={20} flush />;
}
