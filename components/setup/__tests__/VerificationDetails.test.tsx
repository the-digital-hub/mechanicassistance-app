import { render } from '@testing-library/react-native';
import React from 'react';

import { formatPhone, matchPercent, VerificationDetails } from '../VerificationDetails';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('lucide-react-native', () => ({ ShieldCheck: 'ShieldCheck' }));

describe('verification details', () => {
    it('formats a US phone and leaves other values as they came', () => {
        expect(formatPhone('+13054299538')).toBe('+1 (305) 429-9538');
        expect(formatPhone('3054299538')).toBe('+1 (305) 429-9538');
        expect(formatPhone('+5491155551234')).toBe('+5491155551234');
        expect(formatPhone(null)).toBeNull();
    });

    it('shows the face match as a whole percent only when it is a real score', () => {
        expect(matchPercent(96.4)).toBe('96%');
        expect(matchPercent(undefined)).toBeNull();
        expect(matchPercent(140)).toBeNull();
        expect(matchPercent(NaN)).toBeNull();
    });

    it('lists the date, the name on the ID and the account data, and leaves out what is missing', () => {
        const tree = render(
            <VerificationDetails verifiedAt="2026-12-02T15:30:00.000Z" verifiedName="DIEGO A MAZZA" matchScore={97} accountName="Diego Mazza" phone="+13054299538" email={null} />,
        );
        expect(tree.getByText('DIEGO A MAZZA')).toBeTruthy();
        expect(tree.getByText('97%')).toBeTruthy();
        expect(tree.getByText('Diego Mazza')).toBeTruthy();
        expect(tree.getByText('+1 (305) 429-9538')).toBeTruthy();
        expect(tree.queryByText('verification.detailsEmail')).toBeNull();
        expect(tree.queryByText('verification.detailsNotice')).toBeNull();
        expect(tree.getByText('verification.detailsVerifiedOn')).toBeTruthy();
    });
});
