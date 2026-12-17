import { render } from '@testing-library/react-native';
import React from 'react';

import { ScreenCheckinDone } from '../screens-checkin';
import { PhaseBar, ServiceJobContext } from '../ui';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useFocusEffect: jest.fn(), useLocalSearchParams: () => ({}) }));
jest.mock('expo-camera', () => ({ CameraView: 'CameraView', useCameraPermissions: () => [{ granted: true }, jest.fn()] }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));

describe('check-in summary', () => {
    it('lists the scanner row for a repair', () => {
        const tree = render(<ScreenCheckinDone visit={null} vin={null} onStart={() => undefined} />);
        expect(tree.getByTestId('check-in-done-scanner')).toBeTruthy();
    });

    it('has no scanner row for a tow, and keeps the rest', () => {
        const tree = render(<ScreenCheckinDone visit={null} vin={null} noScanner onStart={() => undefined} />);
        expect(tree.queryByTestId('check-in-done-scanner')).toBeNull();
        expect(tree.getByTestId('check-in-done-code')).toBeTruthy();
        expect(tree.getByTestId('check-in-done-photos')).toBeTruthy();
    });
});

describe('a tow or locksmith job reads "service", not "assistance"', () => {
    it('closes the check-in with "Start service" on a service job', () => {
        const tree = render(<ServiceJobContext.Provider value><ScreenCheckinDone visit={null} vin={null} noScanner onStart={() => undefined} /></ServiceJobContext.Provider>);
        expect(tree.getByText('appointments.checkIn.done.startService')).toBeTruthy();
        expect(tree.getByText('appointments.checkIn.done.subtitleService')).toBeTruthy();
        expect(tree.queryByText('appointments.checkIn.done.start')).toBeNull();
    });

    it('keeps "Start assistance" for a repair', () => {
        const tree = render(<ScreenCheckinDone visit={null} vin={null} onStart={() => undefined} />);
        expect(tree.getByText('appointments.checkIn.done.start')).toBeTruthy();
        expect(tree.queryByText('appointments.checkIn.done.startService')).toBeNull();
    });

    it('names the middle phase "Service" on a service job and "Assistance" otherwise', () => {
        const service = render(<ServiceJobContext.Provider value><PhaseBar phase="checkin" /></ServiceJobContext.Provider>);
        expect(service.getByText('appointments.onSite.phases.executionService')).toBeTruthy();
        const repair = render(<PhaseBar phase="checkin" />);
        expect(repair.getByText('appointments.onSite.phases.execution')).toBeTruthy();
    });
});

describe('feasibility question', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ScreenFeasibility } = require('../screens-checkin');

    it('asks a tow whether it can lift and take the vehicle, with no parts to buy but extras to add', () => {
        const tree = render(<ScreenFeasibility tow onYes={() => undefined} onNeedParts={() => undefined} onNo={() => undefined} />);
        expect(tree.getByText('appointments.onSite.tow.feasibility.title')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.tow.feasibility.yes')).toBeTruthy();
        // No auto parts to buy; the third option is the extras the owner approves, as for a locksmith.
        expect(tree.queryByText('appointments.onSite.feasibility.needParts')).toBeNull();
        expect(tree.getByText('appointments.onSite.tow.feasibility.extras')).toBeTruthy();
        expect(tree.getByTestId('feasibility-no')).toBeTruthy();
    });

    it('keeps the repair question for everything else', () => {
        const tree = render(<ScreenFeasibility onYes={() => undefined} onNeedParts={() => undefined} onNo={() => undefined} />);
        expect(tree.getByText('appointments.onSite.feasibility.title')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.tow.feasibility.title')).toBeNull();
    });
});
