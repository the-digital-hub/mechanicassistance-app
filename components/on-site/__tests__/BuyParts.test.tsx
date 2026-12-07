import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { ScreenBuyParts } from '../screens-execution';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: 'MapView', Marker: 'Marker' }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('@/lib/location/currentPosition', () => ({
    getCurrentPositionOrNull: async () => ({ coords: { latitude: 25.76, longitude: -80.19 } }),
}));
jest.mock('@/lib/parts', () => {
    const actual = jest.requireActual('@/lib/parts');
    return {
        ...actual,
        searchNearbyPartsStores: async () => [
            { id: 's1', name: 'AutoZone', address: '1 Main St', latitude: 25.77, longitude: -80.19, distanceMiles: 1.2, openNow: true, closesAt: '2026-12-07T23:00:00Z', phone: '(305) 555-0100' },
        ],
    };
});

describe('ScreenBuyParts', () => {
    it('names the vehicle, takes a price by hand and lists the stores nearby', async () => {
        const tree = render(<ScreenBuyParts obdFilled={false} vehicle="Ford Mustang (2024)" onDone={jest.fn()} />);
        expect(tree.getByText(/vehicleFor.*2024 Ford Mustang/)).toBeTruthy();

        fireEvent.changeText(tree.getByPlaceholderText('appointments.onSite.buyParts.searchPh'), 'Brake pads');
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.add'));
        fireEvent.changeText(tree.getByLabelText(/priceLabel/), '89.50');
        expect(tree.getByText(/\$89.5/)).toBeTruthy();

        fireEvent.press(tree.getByText('appointments.onSite.buyParts.find'));
        expect(tree.getByText('Google Shopping')).toBeTruthy();

        await act(async () => {});
        expect(tree.getAllByText('AutoZone')).toHaveLength(2); // the search link and the store
    });
});
