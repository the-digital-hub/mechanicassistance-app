import { render } from '@testing-library/react-native';
import React from 'react';

import { ScreenCheckinDone } from '../screens-checkin';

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

describe('feasibility question', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { ScreenFeasibility } = require('../screens-checkin');

    it('asks a tow whether it can lift and take the vehicle, with no parts to buy', () => {
        const tree = render(<ScreenFeasibility tow onYes={() => undefined} onNeedParts={() => undefined} onNo={() => undefined} />);
        expect(tree.getByText('appointments.onSite.tow.feasibility.title')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.tow.feasibility.yes')).toBeTruthy();
        expect(tree.queryByTestId('feasibility-parts')).toBeNull();
        expect(tree.getByTestId('feasibility-no')).toBeTruthy();
    });

    it('keeps the repair question for everything else', () => {
        const tree = render(<ScreenFeasibility onYes={() => undefined} onNeedParts={() => undefined} onNo={() => undefined} />);
        expect(tree.getByText('appointments.onSite.feasibility.title')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.tow.feasibility.title')).toBeNull();
    });
});
