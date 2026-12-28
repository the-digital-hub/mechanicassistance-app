import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { ScreenCheckinDone, ScreenDiagnosticsPhotos } from '../screens-checkin';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useFocusEffect: jest.fn(), useLocalSearchParams: () => ({}) }));
jest.mock('expo-camera', () => ({ CameraView: 'CameraView', useCameraPermissions: () => [{ granted: true }, jest.fn()] }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));
// The capture slot opens the camera: here it is a button that says "this photo is in".
jest.mock('../MediaSlot', () => {
    const { Pressable: P, Text: T } = jest.requireActual('react-native');
    return {
        useExistingCaptures: () => [],
        ExtraCaptures: () => null,
        MediaSlot: ({ captureKind, onChange }: { captureKind: string; onChange?: (filled: boolean) => void }) => (
            <P testID={`slot-${captureKind}`} onPress={() => onChange?.(true)}><T>{captureKind}</T></P>
        ),
    };
});

const CONTINUE = 'appointments.onSite.common.continue';

describe('the photos of a check-in', () => {
    it('asks a repair for the plate and the dashboard, and waits for both', () => {
        const onNext = jest.fn();
        const tree = render(<ScreenDiagnosticsPhotos onNext={onNext} />);
        expect(tree.getByTestId('slot-plate')).toBeTruthy();
        expect(tree.getByTestId('slot-dashboard')).toBeTruthy();
        fireEvent.press(tree.getByTestId('slot-plate'));
        fireEvent.press(tree.getByText(CONTINUE));
        expect(onNext).not.toHaveBeenCalled();
        fireEvent.press(tree.getByTestId('slot-dashboard'));
        fireEvent.press(tree.getByText(CONTINUE));
        expect(onNext).toHaveBeenCalledWith(false);
    });

    it('asks a locksmith only for the plate: it may not have got into the vehicle', () => {
        const onNext = jest.fn();
        const tree = render(<ScreenDiagnosticsPhotos dashboardRequired={false} onNext={onNext} />);
        expect(tree.queryByTestId('slot-dashboard')).toBeNull();
        fireEvent.press(tree.getByText(CONTINUE));
        expect(onNext).not.toHaveBeenCalled();
        fireEvent.press(tree.getByTestId('slot-plate'));
        // With the plate in there is nothing left to skip, so the way out is gone and the screen goes on as done.
        expect(tree.queryByTestId('photos-skip')).toBeNull();
        fireEvent.press(tree.getByText(CONTINUE));
        // The backend asks for the dashboard unless told the photos were skipped: with none to wait for, it is told so and lets the diagnostic through.
        expect(onNext).toHaveBeenCalledWith(true);
    });

    it('still lets a locksmith go on without photos, flagged as skipped', () => {
        const onNext = jest.fn();
        const tree = render(<ScreenDiagnosticsPhotos dashboardRequired={false} onNext={onNext} />);
        fireEvent.press(tree.getByTestId('photos-skip'));
        fireEvent.press(tree.getByText(CONTINUE));
        expect(onNext).toHaveBeenCalledWith(true);
    });
});

describe('the check-in summary of a locksmith', () => {
    const media = [{ id: 'm1', kind: 'plate', mediaType: 'image' }] as never;
    const visit = { media } as never;

    it('counts the photos as done with the plate alone', () => {
        const tree = render(<ScreenCheckinDone visit={visit} vin={null} noDashboard onStart={() => undefined} />);
        expect(tree.getByTestId('check-in-done-photos')).toBeTruthy();
        expect(tree.queryByText('appointments.checkIn.done.items.photosMissing')).toBeNull();
    });

    it('keeps asking a repair for the dashboard too', () => {
        const tree = render(<ScreenCheckinDone visit={visit} vin={null} onStart={() => undefined} />);
        expect(tree.getByText('appointments.checkIn.done.items.photosMissing')).toBeTruthy();
    });
});
