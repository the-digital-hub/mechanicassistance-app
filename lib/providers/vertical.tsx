import React, { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { locksmithProviderDAO, towingProviderDAO, type ProviderOnboardingDAO } from '@/lib/dao/TowingProviderDAO';

/** The kinds of provider that sign up as a business with a compliance review. Grúa and cerrajería share the same steps, with their own words. */
export type ProviderVertical = 'towing' | 'locksmith';

export interface VerticalConfig {
    /** Where the setup screens live (`app/(tabs)/<route>`). */
    route: '/towing-onboarding' | '/locksmith-onboarding';
    /** The profile's name of this role ("Tow provider", "Locksmith"). */
    roleKey: 'profile.roleTowing' | 'profile.roleLocksmith';
    /** i18n namespace of the setup's words. */
    ns: 'towingOnboarding' | 'locksmithOnboarding';
    /** Value of the `from` param the identity check is opened with, so it knows which setup it belongs to. */
    from: 'towing' | 'locksmith';
    dao: ProviderOnboardingDAO;
}

export const VERTICALS: Record<ProviderVertical, VerticalConfig> = {
    towing: { route: '/towing-onboarding', roleKey: 'profile.roleTowing', ns: 'towingOnboarding', from: 'towing', dao: towingProviderDAO },
    locksmith: { route: '/locksmith-onboarding', roleKey: 'profile.roleLocksmith', ns: 'locksmithOnboarding', from: 'locksmith', dao: locksmithProviderDAO },
};

const VerticalContext = createContext<ProviderVertical>('towing');

/** Wraps the setup screens of one kind of provider. Without it everything reads as towing, as it always did. */
export function ProviderVerticalProvider({ vertical, children }: { vertical: ProviderVertical; children: React.ReactNode }) {
    return <VerticalContext.Provider value={vertical}>{children}</VerticalContext.Provider>;
}

/** Which kind of provider's setup the screen is in (towing unless a locksmith layout wraps it), with its routes and server access. */
export function useVertical(): VerticalConfig & { vertical: ProviderVertical } {
    const vertical = useContext(VerticalContext);
    return { ...VERTICALS[vertical], vertical };
}

export function useProviderVertical(): VerticalConfig & { vertical: ProviderVertical; tv: (key: string, options?: Record<string, unknown>) => string } {
    const config = useVertical();
    const { t } = useTranslation();
    // The words of this setup: `tv('business.title')` reads `towingOnboarding.business.title` or `locksmithOnboarding.business.title`.
    const tv = (key: string, options?: Record<string, unknown>) => t(`${config.ns}.${key}`, options) as string;
    return { ...config, tv };
}
