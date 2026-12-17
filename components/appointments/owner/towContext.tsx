import type { TFunction } from 'i18next';
import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * What the screen shows when it is not a technician's job: a tow or a locksmith. Its texts then ask i18next for the `_towing` / `_locksmith`
 * variant of a key (tow provider, tow truck / locksmith) and fall back to the plain one.
 */
type Variant = 'towing' | 'locksmith' | null;
const TowContext = createContext<Variant>(null);

export function TowProvider({ tow, locksmith = false, children }: { tow: boolean; locksmith?: boolean; children: ReactNode }) {
    return <TowContext.Provider value={tow ? 'towing' : locksmith ? 'locksmith' : null}>{children}</TowContext.Provider>;
}

/** `useTranslation()` for the appointment pieces: inside a tow every `t(key)` also looks for `key_towing`, inside a locksmith job for `key_locksmith`. */
export function useTowTranslation() {
    const { t, i18n } = useTranslation();
    const variant = useContext(TowContext);
    const variantT = useCallback(((key: string, options?: Record<string, unknown>) => t(key, { ...options, context: variant ?? undefined })) as unknown as TFunction, [t, variant]);
    return { t: variant ? variantT : t, i18n, tow: variant === 'towing', locksmith: variant === 'locksmith' };
}
