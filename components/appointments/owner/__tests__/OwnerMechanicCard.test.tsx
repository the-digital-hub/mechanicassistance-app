import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerMechanicCard, OwnerTechnicianPanel } from '../OwnerSections';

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

describe('a tow or locksmith provider that works through a company', () => {
    it('shows the company under the person, wherever the person is', () => {
        const tree = render(<OwnerMechanicCard mechanic={mechanic} onMessage={jest.fn()} company="DM Towing LLC" />);
        expect(tree.getByText('Juan Pablo A.')).toBeTruthy();
        expect(tree.getByTestId('owner-provider-company')).toBeTruthy();
        expect(tree.getByText('DM Towing LLC')).toBeTruthy();
    });

    it('shows the person alone when there is no company', () => {
        const tree = render(<OwnerMechanicCard mechanic={mechanic} onMessage={jest.fn()} />);
        expect(tree.queryByTestId('owner-provider-company')).toBeNull();
    });

    it('does not repeat it at a repair shop, where the shop name is already the title', () => {
        const tree = render(<OwnerMechanicCard mechanic={mechanic} onMessage={jest.fn()} shop shopInfo={{ name: 'Weston Auto Care' }} company="DM Towing LLC" />);
        expect(tree.queryByTestId('owner-provider-company')).toBeNull();
    });

    it('lists the company first on the Provider tab', () => {
        const tree = render(<OwnerTechnicianPanel mechanic={mechanic} company="DM Towing LLC" />);
        expect(tree.getByText('DM Towing LLC')).toBeTruthy();
        expect(tree.getByText('appointments.ownerAccepted.rows.company')).toBeTruthy();
    });
});

