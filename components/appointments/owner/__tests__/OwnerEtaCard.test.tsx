import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerEtaCard } from '../OwnerSections';

jest.mock('@/hooks/useAppointmentEta', () => ({ formatEtaTime: () => '' }));
jest.mock('@/components/appointments/MechanicArrivalCard', () => ({ PulseDot: () => null }));
jest.mock('../OwnerRouteMap', () => ({ OwnerRouteMap: () => null }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }),
}));

const K = 'appointments.ownerAccepted';

const base = {
    departed: false,
    scheduledFor: null,
    minutesAway: null,
    etaTime: null,
    loading: false,
    mechanicName: 'Juan P.',
    destination: null,
    mechanicCoords: null,
    polyline: null,
};

describe('OwnerEtaCard', () => {
    // After the owner picks a quote the appointment is still the open request for a moment, before it turns 'accepted': it must not
    // flash "Service finished".
    it.each(['pending', 'offered', 'open', ''])('says the mechanic is getting ready while the status is "%s"', (status) => {
        const tree = render(<OwnerEtaCard {...base} status={status} />);
        expect(tree.queryByText(`${K}.doneTitle`)).toBeNull();
        expect(tree.getByText(`${K}.preparingTitle`)).toBeTruthy();
    });

    it('says the mechanic is getting ready once accepted and before heading out', () => {
        const tree = render(<OwnerEtaCard {...base} status="accepted" />);
        expect(tree.getByText(`${K}.preparingTitle`)).toBeTruthy();
    });

    it('says the service is initiated on site', () => {
        const tree = render(<OwnerEtaCard {...base} status="in_progress" />);
        expect(tree.getByText(`${K}.onSiteTitle`)).toBeTruthy();
    });

    it.each(['awaiting_confirmation', 'completed', 'disputed'])('says the service is finished only when it is over: "%s"', (status) => {
        const tree = render(<OwnerEtaCard {...base} status={status} />);
        expect(tree.getByText(`${K}.doneTitle`)).toBeTruthy();
    });

    it('keeps a shop job waiting for the drop-off, not finished, right after the quote is chosen', () => {
        const tree = render(<OwnerEtaCard {...base} status="pending" shop shopInfo={{ name: 'Weston Auto Care', address: null }} />);
        expect(tree.getByText(`${K}.shopPill`)).toBeTruthy();
    });
});
