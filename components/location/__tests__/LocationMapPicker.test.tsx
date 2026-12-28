import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { LocationMapPicker, type PickedPlace } from '../LocationMapPicker';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));
jest.mock('@/components/ui/Map', () => ({ __esModule: true, default: 'MapView', Marker: 'Marker' }));
jest.mock('@/components/ui/AddressAutocomplete', () => {
    const { Pressable: P, Text: T } = jest.requireActual('react-native');
    return {
        AddressAutocomplete: ({ onSelect }: { onSelect: (a: unknown) => void }) => (
            <P testID="search-pick" onPress={() => onSelect({ formatted: '920 Golden Cane Dr, Weston, FL 33327', street: '920 Golden Cane Dr', city: 'Weston', state: 'FL', zip: '33327', locationLat: 26.1, locationLng: -80.4 })}><T>search</T></P>
        ),
    };
});
// The sheet shows its options only while open.
jest.mock('@/components/dashboard/OwnerHomeBlocks', () => {
    const { Pressable: P, Text: T, View: V } = jest.requireActual('react-native');
    return {
        OwnerSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <V>{children}</V> : null),
        SheetOption: ({ title, onPress }: { title: string; onPress: () => void }) => <P testID={`option-${title}`} onPress={onPress}><T>{title}</T></P>,
    };
});
jest.mock('expo-location', () => ({
    requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    reverseGeocodeAsync: async () => [],
    geocodeAsync: async () => [],
    Accuracy: { Balanced: 3 },
}));
jest.mock('@/lib/location/currentPosition', () => ({ getCurrentPositionOrNull: async () => ({ coords: { latitude: 25.76, longitude: -80.19 } }) }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: jest.fn() }));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const home = { id: 'h1', type: 'home', street: '1 Main St', city: 'Miami', state: 'FL', zip: '33101', locationLat: 25.8, locationLng: -80.2 } as never;

describe('the map of the pickup picker', () => {
    it('starts open, on where the phone is', async () => {
        const tree = render(<LocationMapPicker value={null} onChange={jest.fn()} addresses={[]} />);
        await flush();
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeTruthy();
        expect(tree.queryByTestId('adjust-on-map')).toBeNull();
    });

    it('closes when an address is chosen, so the next field is in reach', async () => {
        const onChange = jest.fn();
        const tree = render(<LocationMapPicker value={null} onChange={onChange} addresses={[]} />);
        await flush();
        fireEvent.press(tree.getByTestId('search-pick'));
        await flush();
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeNull();
        expect(tree.getByTestId('adjust-on-map')).toBeTruthy();
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 26.1, lng: -80.4, source: 'search' }));
    });

    it('closes when a saved address is chosen, and opens again with "My current location"', async () => {
        const onChange = jest.fn();
        const tree = render(<LocationMapPicker value={null} onChange={onChange} addresses={[home]} />);
        await flush();
        fireEvent.press(tree.getByTestId('selected-location-card'));
        fireEvent.press(tree.getByTestId('option-addresses.name.home'));
        await flush();
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeNull();
        fireEvent.press(tree.getByTestId('selected-location-card'));
        fireEvent.press(tree.getByTestId('option-requestAssistance.locationMap.myCurrentLocation'));
        await flush();
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeTruthy();
        expect(tree.queryByTestId('adjust-on-map')).toBeNull();
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'current' }));
    });

    it('opens on the chosen place with "Adjust the pin on the map", without replacing the address', async () => {
        const onChange = jest.fn();
        const place: PickedPlace = { line: '920 Golden Cane Dr, Weston', lat: 26.1, lng: -80.4, zip: '33327', city: 'Weston', state: 'FL', source: 'search' };
        const tree = render(<LocationMapPicker value={place} onChange={onChange} addresses={[]} />);
        await flush();
        // A restored place that came from a search starts closed.
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeNull();
        fireEvent.press(tree.getByTestId('adjust-on-map'));
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeTruthy();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('starts open for a restored place that was the phone\'s own position', async () => {
        const place: PickedPlace = { line: 'My Current Location', lat: 25.76, lng: -80.19, zip: '', city: '', state: '', source: 'current' };
        const tree = render(<LocationMapPicker value={place} onChange={jest.fn()} addresses={[]} />);
        await flush();
        expect(tree.UNSAFE_queryByType('MapView' as never)).toBeTruthy();
    });
});
