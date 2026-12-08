import { render } from '@testing-library/react-native';
import React from 'react';

import { OwnerVisitTimeline } from '../OwnerSections';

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
