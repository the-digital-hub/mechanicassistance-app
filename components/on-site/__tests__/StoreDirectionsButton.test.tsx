import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { StoreDirectionsButton } from '../StoreDirectionsButton';

const mockOpenDirections = jest.fn();
jest.mock('@/lib/maps/directions', () => ({ openDirections: (...args: unknown[]) => mockOpenDirections(...args) }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: 'MapView', Marker: 'Marker' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const store = { name: 'AutoZone', address: '1 Main St, Weston, FL', latitude: 26.1, longitude: -80.4 };

describe('StoreDirectionsButton', () => {
    beforeEach(() => mockOpenDirections.mockReset());

    it('opens the store on a map over the screen, and "Open in Maps" hands the route to the maps app', () => {
        const tree = render(<StoreDirectionsButton store={store} />);
        expect(tree.queryByTestId('store-map-sheet')).toBeNull();
        fireEvent.press(tree.getByTestId('store-directions'));
        expect(tree.getByTestId('store-map-sheet')).toBeTruthy();
        expect(mockOpenDirections).not.toHaveBeenCalled(); // no new screen, no jump to the maps app yet
        fireEvent.press(tree.getByTestId('store-map-open-in-maps'));
        expect(mockOpenDirections).toHaveBeenCalledWith({ address: store.address, lat: 26.1, lng: -80.4 }, expect.any(String));
    });

    it('goes straight to the maps app for a store typed by hand (no position to show)', () => {
        const tree = render(<StoreDirectionsButton store={{ name: 'Corner shop', address: '9 Side St', latitude: 0, longitude: 0 }} />);
        fireEvent.press(tree.getByTestId('store-directions'));
        expect(tree.queryByTestId('store-map-sheet')).toBeNull();
        expect(mockOpenDirections).toHaveBeenCalledWith({ address: '9 Side St' }, expect.any(String));
    });
});
