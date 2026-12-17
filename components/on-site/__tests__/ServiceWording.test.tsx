import { renderHook } from '@testing-library/react-native';
import i18next from 'i18next';
import React from 'react';
import { initReactI18next } from 'react-i18next';

import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';

import { ServiceJobContext, useServiceTranslation } from '../ui';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));

beforeAll(async () => {
    await i18next.use(initReactI18next).init({
        lng: 'en',
        fallbackLng: 'en',
        resources: { en: { translation: en }, es: { translation: es } },
        interpolation: { escapeValue: false },
    });
});

const wrapper = (service: boolean) => ({ children }: { children: React.ReactNode }) => (
    <ServiceJobContext.Provider value={service}>{children}</ServiceJobContext.Provider>
);

describe('the on-site screens of a tow or a locksmith say "service"', () => {
    it('reads "service" on a service job and keeps "assistance" on a technician job', () => {
        const service = renderHook(() => useServiceTranslation(), { wrapper: wrapper(true) }).result.current.t;
        const repair = renderHook(() => useServiceTranslation(), { wrapper: wrapper(false) }).result.current.t;
        expect(service('appointments.onSite.close.finish')).toBe('Finish service');
        expect(repair('appointments.onSite.close.finish')).toBe('Finish assistance');
        expect(service('appointments.onSite.done.finished')).toBe('Service finished');
        expect(repair('appointments.onSite.done.finished')).toBe('Assistance finished');
        expect(service('appointments.onSite.resolve.question')).toBe('Is the service resolved?');
    });

    it('falls back to the plain text for a key with no service variant', () => {
        const service = renderHook(() => useServiceTranslation(), { wrapper: wrapper(true) }).result.current.t;
        expect(service('appointments.onSite.common.continue')).toBe(i18next.t('appointments.onSite.common.continue'));
    });

    it('speaks Spanish too', async () => {
        await i18next.changeLanguage('es');
        const service = renderHook(() => useServiceTranslation(), { wrapper: wrapper(true) }).result.current.t;
        expect(service('appointments.onSite.close.finish')).toBe('Terminar servicio');
        expect(service('appointments.onSite.done.completed')).toBe('Servicio completado');
        await i18next.changeLanguage('en');
    });

    it('says tow provider on the owner\'s extras card for a tow, locksmith for a locksmith', () => {
        const t = i18next.t.bind(i18next);
        expect(t('appointments.partsApproval.extrasSub', { context: 'towing' })).toBe('Your tow provider wants to add these to the job.');
        expect(t('appointments.partsApproval.extrasSub', { context: 'locksmith' })).toBe('Your locksmith wants to add these to the job.');
        expect(t('appointments.onSite.tow.extras.suggestions.winch')).toBe('Winch / recovery');
        expect(t('appointments.onSite.tow.feasibility.extras')).toBe("Yes, and I'll add extras");
    });

    it('says on whose behalf the provider came, in both languages', async () => {
        expect(i18next.t('appointments.ownerReview.onBehalfOf', { company: 'DM Towing LLC' })).toBe('On behalf of DM Towing LLC');
        await i18next.changeLanguage('es');
        expect(i18next.t('appointments.ownerReview.onBehalfOf', { company: 'DM Towing LLC' })).toBe('En representación de DM Towing LLC');
        await i18next.changeLanguage('en');
    });

    it('has the service variant of every "assistance" text that the head out and the close-out show', () => {
        const t = i18next.t.bind(i18next);
        // The head-out button and the accepted card, for a tow and for a locksmith (the appointment screen asks for the job's context).
        for (const context of ['towing', 'locksmith']) {
            expect(t('appointments.detail.headOut', { context })).toBe('Head out for the service');
            expect(t('appointments.ownerAccepted.title', { context })).toBe('Service accepted');
            expect(t('appointments.ownerAccepted.timeline.title', { context })).toBe('Service timeline');
            expect(t('appointments.ownerReview.subtitle', { context })).toBe('How did the service go?');
        }
        // A technician's job keeps its own words.
        expect(t('appointments.detail.headOut')).toBe('Head out for the assistance');
    });
});
