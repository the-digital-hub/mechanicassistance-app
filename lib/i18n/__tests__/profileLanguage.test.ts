const mockUpdate = jest.fn();

jest.mock('@/lib/dao/UserDAO', () => ({ userDAO: { update: (...args: unknown[]) => mockUpdate(...args) } }));

import { languageToWrite, supportedLanguageOf, syncProfileLanguage } from '../profileLanguage';

describe('supportedLanguageOf', () => {
    it('reads the language of a locale tag', () => {
        expect(supportedLanguageOf('es')).toBe('es');
        expect(supportedLanguageOf('es-AR')).toBe('es');
        expect(supportedLanguageOf('EN-us')).toBe('en');
        expect(supportedLanguageOf(' en ')).toBe('en');
    });

    it('has nothing for a language the server does not write in', () => {
        expect(supportedLanguageOf('pt-BR')).toBeNull();
        expect(supportedLanguageOf('')).toBeNull();
        expect(supportedLanguageOf(null)).toBeNull();
        expect(supportedLanguageOf(undefined)).toBeNull();
    });
});

describe('languageToWrite', () => {
    it('writes the app language when the profile has none', () => {
        expect(languageToWrite(null, 'en')).toBe('en');
        expect(languageToWrite(undefined, 'es-MX')).toBe('es');
    });

    it('writes it when the profile says another one', () => {
        expect(languageToWrite('es', 'en')).toBe('en');
        expect(languageToWrite('en', 'es')).toBe('es');
    });

    it('writes nothing when the profile already says it, whatever the regional tag', () => {
        expect(languageToWrite('en', 'en')).toBeNull();
        expect(languageToWrite('es', 'es-AR')).toBeNull();
    });

    it('writes nothing for an app language the server has no text for', () => {
        expect(languageToWrite('es', 'pt')).toBeNull();
        expect(languageToWrite(null, undefined)).toBeNull();
    });
});

describe('syncProfileLanguage', () => {
    beforeEach(() => mockUpdate.mockReset());

    it('sends only the language, to the profile of that person', async () => {
        mockUpdate.mockResolvedValue(undefined);
        expect(await syncProfileLanguage({ id: 'u-1', language: null }, 'en-US')).toBe('en');
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith('u-1', { language: 'en' });
    });

    it('sends nothing when the profile is already right', async () => {
        expect(await syncProfileLanguage({ id: 'u-1', language: 'es' }, 'es')).toBeNull();
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('answers null, and never throws, when the server refuses or is unreachable', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        mockUpdate.mockRejectedValue(new Error('Network request failed'));
        await expect(syncProfileLanguage({ id: 'u-1', language: null }, 'es')).resolves.toBeNull();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});
