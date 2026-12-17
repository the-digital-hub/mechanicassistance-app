import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerVisitTimeline } from '../OwnerSections';
import { TowProvider } from '../towContext';

jest.mock('@/hooks/useAppointmentEta', () => ({ formatEtaTime: () => '' }));
jest.mock('@/components/appointments/MechanicArrivalCard', () => ({ PulseDot: () => null }));
jest.mock('../OwnerRouteMap', () => ({ OwnerRouteMap: () => null }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));

const base = { status: 'in_progress', departed: true, minutesAway: null, arrivedAt: null };

describe('OwnerVisitTimeline parts step', () => {
    it('has no parts step when nothing is bought', () => {
        const tree = render(<OwnerVisitTimeline {...base} stage="inspecting" />);
        expect(tree.queryByText(/timeline\.parts$/)).toBeNull();
    });

    it('adds "Getting the parts" after the check, and it is the step in progress while waiting for the owner', () => {
        const tree = render(<OwnerVisitTimeline {...base} stage="inspecting" parts="waiting" />);
        expect(tree.getByText(/timeline\.parts$/)).toBeTruthy();
        expect(tree.getByText(/timeline\.partsWaiting$/)).toBeTruthy();
        expect(tree.queryByText(/timeline\.fixingNow$/)).toBeNull();
    });

    it('says the technician is at the store, then that the parts are bought and the fix is next', () => {
        const out = render(<OwnerVisitTimeline {...base} stage="inspecting" parts="out" />);
        expect(out.getByText(/timeline\.partsOut$/)).toBeTruthy();
        const bought = render(<OwnerVisitTimeline {...base} stage="fixing" parts="bought" />);
        expect(bought.getByText(/timeline\.partsDone$/)).toBeTruthy();
        expect(bought.getByText(/timeline\.fixingNow$/)).toBeTruthy();
    });
});

describe('OwnerVisitTimeline of a tow (MA-725)', () => {
    const tow = (props: Record<string, unknown>) => render(<TowProvider tow><OwnerVisitTimeline {...base} stage="arrived" {...props} /></TowProvider>);

    it('has the hook-up and the road to the destination instead of the check and the fix', () => {
        const tree = tow({});
        expect(tree.getByText(/timelineTow\.hook$/)).toBeTruthy();
        expect(tree.getByText(/timelineTow\.dropoff$/)).toBeTruthy();
        expect(tree.queryByText(/timeline\.inspecting$/)).toBeNull();
        expect(tree.queryByText(/timeline\.fixing$/)).toBeNull();
    });

    it('is hooking up after the check-in, until the server says the vehicle is hooked', () => {
        expect(tow({ towStage: null }).getByText(/timelineTow\.hookNow$/)).toBeTruthy();
        expect(tow({ towStage: 'hooked' }).getByText(/timelineTow\.hookNow$/)).toBeTruthy();
    });

    it('is on the road to the destination once the provider heads out, with the hook-up done', () => {
        const tree = tow({ towStage: 'en_route_dropoff' });
        expect(tree.getByText(/timelineTow\.dropoffNow$/)).toBeTruthy();
        expect(tree.getByText(/timelineTow\.hookDone$/)).toBeTruthy();
    });

    it('has the road done once delivered, and the close-out is the one in progress', () => {
        const tree = tow({ towStage: 'delivered' });
        expect(tree.getByText(/timelineTow\.dropoffDone$/)).toBeTruthy();
        expect(tree.getByText(/timeline\.closingNow$/)).toBeTruthy();
    });

    it('does not change a technician\'s timeline', () => {
        const tree = render(<OwnerVisitTimeline {...base} stage="inspecting" towStage="en_route_dropoff" />);
        expect(tree.queryByText(/timelineTow/)).toBeNull();
        expect(tree.getByText(/timeline\.inspecting$/)).toBeTruthy();
    });
});
