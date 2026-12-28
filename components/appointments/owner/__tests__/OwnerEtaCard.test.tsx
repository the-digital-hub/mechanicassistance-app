import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerEtaCard } from '../OwnerSections';

jest.mock('@/hooks/useAppointmentEta', () => ({ formatEtaTime: () => '' }));
jest.mock('@/components/appointments/MechanicArrivalCard', () => ({ PulseDot: () => null }));
const mockMap = jest.fn();
jest.mock('../OwnerRouteMap', () => ({ OwnerRouteMap: (props: unknown) => { mockMap(props); return null; } }));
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

    describe('a tow carrying the vehicle to the destination', () => {
        const truck = { latitude: 26.01, longitude: -80.2 };
        const dropoff = { latitude: 26.1, longitude: -80.3 };

        beforeEach(() => mockMap.mockClear());

        it('reads "to the destination", not "Service initiated", and keeps the map', () => {
            const tree = render(<OwnerEtaCard {...base} status="in_progress" delivering destination={dropoff} mechanicCoords={truck} polyline="abc" />);
            expect(tree.getByText(`${K}.deliveringPill`)).toBeTruthy();
            expect(tree.getByText(`${K}.deliveringTitle`)).toBeTruthy();
            expect(tree.queryByText(`${K}.onSiteTitle`)).toBeNull();
            expect(tree.getByText(`${K}.destination`)).toBeTruthy();
            expect(mockMap).toHaveBeenCalledWith(expect.objectContaining({ destination: dropoff, mechanic: truck, polyline: 'abc' }));
        });

        it('shows the minutes to the destination when the server sends them', () => {
            const tree = render(<OwnerEtaCard {...base} status="in_progress" delivering minutesAway={18} destination={dropoff} mechanicCoords={truck} />);
            expect(tree.getByText(`${K}.minAway`)).toBeTruthy();
            expect(tree.getByText('18')).toBeTruthy();
        });

        it('still follows the truck when the destination is to be agreed (no pin)', () => {
            render(<OwnerEtaCard {...base} status="in_progress" delivering destination={null} mechanicCoords={truck} />);
            expect(mockMap).toHaveBeenCalledWith(expect.objectContaining({ destination: null, mechanic: truck }));
        });

        it('says the vehicle is delivered, not "Service initiated", once it reaches the destination', () => {
            const tree = render(<OwnerEtaCard {...base} status="in_progress" towStage="delivered" />);
            expect(tree.getByText(`${K}.deliveredPill`)).toBeTruthy();
            expect(tree.getByText(`${K}.deliveredTitle`)).toBeTruthy();
            expect(tree.queryByText(`${K}.onSiteTitle`)).toBeNull();
        });

        it('says the vehicle is hooked up between the check-in and the road', () => {
            const tree = render(<OwnerEtaCard {...base} status="in_progress" towStage="hooked" />);
            expect(tree.getByText(`${K}.hookedPill`)).toBeTruthy();
            expect(tree.getByText(`${K}.hookedTitle`)).toBeTruthy();
            expect(tree.queryByText(`${K}.onSiteTitle`)).toBeNull();
        });

        it('keeps "Service initiated" for a tow with no stage yet, and "finished" once the job is over', () => {
            expect(render(<OwnerEtaCard {...base} status="in_progress" towStage={null} />).getByText(`${K}.onSiteTitle`)).toBeTruthy();
            expect(render(<OwnerEtaCard {...base} status="completed" towStage="delivered" />).getByText(`${K}.doneTitle`)).toBeTruthy();
        });

        it('has no map on site once the vehicle is not being carried', () => {
            render(<OwnerEtaCard {...base} status="in_progress" destination={dropoff} mechanicCoords={truck} />);
            expect(mockMap).not.toHaveBeenCalled();
        });
    });
});
