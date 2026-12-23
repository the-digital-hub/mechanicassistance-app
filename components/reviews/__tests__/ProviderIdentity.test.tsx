import { render } from '@testing-library/react-native';
import React from 'react';

import { ProviderIdentity } from '../ProviderIdentity';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));

describe('who the owner is rating', () => {
    it('shows the person and, under the name, the company they did the job on behalf of', () => {
        const tree = render(<ProviderIdentity name="Diego Mazza" photo="https://x/y.png" company="DM Towing LLC" subtitle="How did it go?" />);
        expect(tree.getByText('Diego Mazza')).toBeTruthy();
        expect(tree.getByTestId('provider-company')).toBeTruthy();
        expect(tree.getByText('appointments.ownerReview.onBehalfOf:{"company":"DM Towing LLC"}')).toBeTruthy();
        expect(tree.getByText('How did it go?')).toBeTruthy();
    });

    it('shows the person alone when there is no company', () => {
        const tree = render(<ProviderIdentity name="Diego Mazza" subtitle="How did it go?" />);
        expect(tree.getByText('Diego Mazza')).toBeTruthy();
        expect(tree.queryByTestId('provider-company')).toBeNull();
    });
});
