import type { TFunction } from 'i18next';
import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** True while the screen shows a tow: its texts then ask i18next for the `_towing` variant of a key (tow provider, tow truck) and fall back to the plain one. */
const TowContext = createContext(false);

export function TowProvider({ tow, children }: { tow: boolean; children: ReactNode }) {
    return <TowContext.Provider value={tow}>{children}</TowContext.Provider>;
}

/** `useTranslation()` for the appointment pieces: inside a tow, every `t(key)` also looks for `key_towing`. */
export function useTowTranslation() {
    const { t, i18n } = useTranslation();
    const tow = useContext(TowContext);
    const towT = useCallback(((key: string, options?: Record<string, unknown>) => t(key, { ...options, context: 'towing' })) as unknown as TFunction, [t]);
    return { t: tow ? towT : t, i18n, tow };
}
