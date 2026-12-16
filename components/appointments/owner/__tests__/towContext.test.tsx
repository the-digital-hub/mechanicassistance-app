import { renderHook } from '@testing-library/react-native';
import mockI18next from 'i18next';
import React from 'react';

import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';

import { TowProvider, useTowTranslation } from '../towContext';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: mockI18next.t.bind(mockI18next), i18n: mockI18next }),
}));

const wrap = (tow: boolean) => ({ children }: { children: React.ReactNode }) => <TowProvider tow={tow}>{children}</TowProvider>;

describe('tow wording on the appointment screen', () => {
    beforeAll(async () => {
        await mockI18next.init({ lng: 'en', fallbackLng: 'en', resources: { en: { translation: en }, es: { translation: es } }, interpolation: { escapeValue: false } });
    });

    it('says tow provider and tow truck inside a tow', () => {
        const { result } = renderHook(() => useTowTranslation(), { wrapper: wrap(true) });
        expect(result.current.t('appointments.ownerAccepted.titleImmediate')).toBe('Tow provider assigned');
        expect(result.current.t('appointments.ownerAccepted.assignedTechnician')).toBe('ASSIGNED TOW PROVIDER');
        expect(result.current.t('appointments.ownerAccepted.mapTitle')).toBe("Tow truck's route");
        expect(result.current.t('appointments.ownerAccepted.timeline.fixing')).toBe('Towing to the destination');
    });

    it('keeps technician everywhere else', () => {
        const { result } = renderHook(() => useTowTranslation(), { wrapper: wrap(false) });
        expect(result.current.t('appointments.ownerAccepted.titleImmediate')).toBe('Technician assigned');
        expect(result.current.t('appointments.ownerAccepted.timeline.fixing')).toBe('Fixing the issue');
    });

    it('falls back to the plain text for a key with no tow variant', () => {
        const { result } = renderHook(() => useTowTranslation(), { wrapper: wrap(true) });
        expect(result.current.t('appointments.ownerAccepted.timeline.title')).toBe('Assistance timeline');
    });

    it('has a tow variant in Spanish for every one in English', () => {
        const keys = (o: Record<string, unknown>, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, p + k + '.') : k.endsWith('_towing') ? [p + k] : []));
        expect(keys(es as never).sort()).toEqual(keys(en as never).sort());
        expect(keys(en as never).length).toBeGreaterThan(10);
    });
});
