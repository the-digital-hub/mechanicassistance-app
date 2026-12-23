import { renderHook } from '@testing-library/react-native';
import mockI18next from 'i18next';
import React from 'react';

import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';

import { TowProvider, useTowTranslation } from '../towContext';

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: mockI18next.t.bind(mockI18next), i18n: mockI18next }),
}));

const wrap = (tow: boolean, locksmith = false) => ({ children }: { children: React.ReactNode }) => <TowProvider tow={tow} locksmith={locksmith}>{children}</TowProvider>;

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
        expect(result.current.t('appointments.detail.headOutFailed')).toBe("Couldn't start the trip. Check your connection and try again.");
    });

    it('says locksmith, never technician or tow, inside a locksmith job', () => {
        const { result } = renderHook(() => useTowTranslation(), { wrapper: wrap(false, true) });
        expect(result.current.locksmith).toBe(true);
        expect(result.current.tow).toBe(false);
        expect(result.current.t('appointments.ownerAccepted.titleImmediate')).toBe('Locksmith assigned');
        expect(result.current.t('appointments.ownerAccepted.assignedTechnician')).toBe('ASSIGNED LOCKSMITH');
        expect(result.current.t('appointments.ownerAccepted.tabs.mechanic')).toBe('Locksmith');
        expect(result.current.t('appointments.ownerAccepted.checkInBannerRest')).toBe('The locksmith will scan it when they arrive.');
        expect(result.current.t('appointments.ownerAccepted.waitingPosition')).toBe("Waiting for the locksmith's location");
        expect(result.current.t('appointments.ownerAccepted.mapTitle')).toBe("Locksmith's route");
    });

    it('keeps a tow a tow when both are asked for: the tow wording wins', () => {
        const { result } = renderHook(() => useTowTranslation(), { wrapper: wrap(true, true) });
        expect(result.current.tow).toBe(true);
        expect(result.current.t('appointments.ownerAccepted.titleImmediate')).toBe('Tow provider assigned');
    });

    it('has a locksmith variant in Spanish for every one in English, and no tow words in any of them', () => {
        const keys = (o: Record<string, unknown>, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, p + k + '.') : k.endsWith('_locksmith') ? [p + k] : []));
        expect(keys(es as never).sort()).toEqual(keys(en as never).sort());
        expect(keys(en as never).length).toBeGreaterThan(30);
        const values = (o: Record<string, unknown>): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? values(v as Record<string, unknown>) : k.endsWith('_locksmith') ? [String(v)] : []));
        for (const text of [...values(en as never), ...values(es as never)]) expect(text).not.toMatch(/tow|grúa|technician|mechanic|técnico|mecánico/i);
    });

    it('has a tow variant in Spanish for every one in English', () => {
        const keys = (o: Record<string, unknown>, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, p + k + '.') : k.endsWith('_towing') ? [p + k] : []));
        expect(keys(es as never).sort()).toEqual(keys(en as never).sort());
        expect(keys(en as never).length).toBeGreaterThan(10);
    });
});
