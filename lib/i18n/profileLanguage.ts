import { userDAO } from '@/lib/dao/UserDAO';
import type { SupportedLanguage } from '@/lib/i18n';

/** `es-AR` → `es`, `en-US` → `en`; any other language is one the server has no text for, so nothing to write. */
export function supportedLanguageOf(language?: string | null): SupportedLanguage | null {
    const tag = language?.trim().toLowerCase() ?? '';
    if (tag.startsWith('es')) return 'es';
    if (tag.startsWith('en')) return 'en';
    return null;
}

/**
 * The language to write into the profile, or null when the profile already says it (or the app's language is not one
 * the server writes in). Pure, so the rule can be tested without a phone.
 */
export function languageToWrite(profileLanguage: string | null | undefined, appLanguage: string | null | undefined): SupportedLanguage | null {
    const app = supportedLanguageOf(appLanguage);
    if (!app) return null;
    return supportedLanguageOf(profileLanguage) === app ? null : app;
}

/**
 * Writes the app's language into the profile (`PATCH /users/:id { language }`) when it differs, so the emails the server
 * sends — welcome, password reset, email change, receipts — come in the language the person uses. Answers the language
 * written, or null when nothing was sent or the call failed: a failure only costs a retry at the next sign-in or language
 * change, and must never break the screen that triggered it.
 */
export async function syncProfileLanguage(
    profile: { id: string; language?: string | null },
    appLanguage: string | null | undefined,
): Promise<SupportedLanguage | null> {
    const language = languageToWrite(profile.language, appLanguage);
    if (!language) return null;
    try {
        await userDAO.update(profile.id, { language });
        return language;
    } catch (error) {
        console.warn('[language] Could not write the language into the profile:', (error as Error).message);
        return null;
    }
}
