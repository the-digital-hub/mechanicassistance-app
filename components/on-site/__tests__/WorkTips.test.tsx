import { render } from '@testing-library/react-native';
import React from 'react';

import en from '@/lib/i18n/locales/en.json';
import es from '@/lib/i18n/locales/es.json';

import { TipCard } from '../WorkingAnimation';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }),
}));

type Tips = Record<string, string>;
const tipsOf = (locale: typeof en, who: 'tow' | 'locksmith'): Tips => (locale.appointments.onSite[who].resolve as unknown as { tips: Tips }).tips;

describe('the reminders shown while a tow or a locksmith job is under way', () => {
    it('are a card of their own, not the repair\'s', () => {
        const tow = render(<TipCard kind="tow" />);
        expect(tow.getByText('appointments.onSite.tow.resolve.tips.photos')).toBeTruthy();
        expect(tow.queryByText('appointments.onSite.resolve.tips.fluids')).toBeNull();
        const lock = render(<TipCard kind="locksmith" />);
        expect(lock.getByText('appointments.onSite.locksmith.resolve.tips.owner')).toBeTruthy();
        expect(lock.queryByText('appointments.onSite.resolve.tips.fluids')).toBeNull();
    });
    it('keep the repair\'s own for a technician', () => {
        const repair = render(<TipCard />);
        expect(repair.getByText('appointments.onSite.resolve.tips.photos')).toBeTruthy();
    });
    it.each([['en', en], ['es', es]] as const)('say nothing of fluids, parts or repairs (%s)', (_lang, locale) => {
        for (const who of ['tow', 'locksmith'] as const) {
            const tips = tipsOf(locale as typeof en, who);
            expect(Object.keys(tips).length).toBe(5);
            for (const text of Object.values(tips)) expect(text).not.toMatch(/fluid|torque|part\b|parts\b|repair|oil|brake|nivel|torque|pieza|repuesto|aceite|freno|repar/i);
        }
    });
    it('exist for both languages in the same five keys', () => {
        for (const who of ['tow', 'locksmith'] as const) {
            expect(Object.keys(tipsOf(es as unknown as typeof en, who)).sort()).toEqual(Object.keys(tipsOf(en, who)).sort());
        }
    });
});
