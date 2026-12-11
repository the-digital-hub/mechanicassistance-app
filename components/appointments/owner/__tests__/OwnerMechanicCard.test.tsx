import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerMechanicCard } from '../OwnerSections';

jest.mock('@/hooks/useAppointmentEta', () => ({ formatEtaTime: () => '' }));
jest.mock('@/components/appointments/MechanicArrivalCard', () => ({ PulseDot: () => null }));
jest.mock('../OwnerRouteMap', () => ({ OwnerRouteMap: () => null }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }),
}));

const mechanic = { id: 'm1', displayName: 'Juan Pablo A.', initials: 'JA', profileImage: null, avgRating: 5, ratingCount: 3, servicesCount: 10, aseCertified: false, idVerified: true };

describe('OwnerMechanicCard at a repair shop', () => {
    it('shows the business name as the title and the person under it', () => {
        const tree = render(<OwnerMechanicCard mechanic={mechanic} onMessage={jest.fn()} shop shopInfo={{ name: 'Weston Auto Care', address: '1 Main St, Weston, FL' }} />);
        expect(tree.getByText('Weston Auto Care')).toBeTruthy();
        expect(tree.getByTestId('owner-shop-person')).toHaveTextContent('Juan Pablo A.');
    });

    it('falls back to the person when the backend sends no business name', () => {
        const tree = render(<OwnerMechanicCard mechanic={mechanic} onMessage={jest.fn()} shop shopInfo={{ name: null, address: '1 Main St, Weston, FL' }} />);
        expect(tree.getByText('Juan Pablo A.')).toBeTruthy();
        expect(tree.queryByTestId('owner-shop-person')).toBeNull();
    });
});
