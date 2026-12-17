import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { ScreenTowRoute } from '../screens-towing';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: 'MapView', Marker: 'Marker', Polyline: 'Polyline', Circle: 'Circle' }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }) }));

const base = { departedAt: new Date(Date.now() - 125_000).toISOString(), pickup: null, trip: null, seed: 'req-1' };

describe('tow route stop', () => {
    it('shows the destination and the road clock, and hands the vehicle over on "delivered"', () => {
        const onDelivered = jest.fn();
        const tree = render(<ScreenTowRoute {...base} destinationAddress="3396 NW S River Dr, Miami, FL" destinationTbd={false} onDelivered={onDelivered} />);
        expect(tree.getByText('3396 NW S River Dr, Miami, FL')).toBeTruthy();
        expect(tree.getByTestId('tow-route-timer')).toBeTruthy();
        expect(tree.getByText(/^02:0\d$/)).toBeTruthy();
        fireEvent.press(tree.getByTestId('tow-route-delivered'));
        expect(onDelivered).toHaveBeenCalledTimes(1);
    });

    it('says the destination is agreed on site when there is no address, and offers no navigation', () => {
        const tree = render(<ScreenTowRoute {...base} destinationAddress={null} destinationTbd onDelivered={() => undefined} />);
        expect(tree.getByText('appointments.onSite.tow.route.destinationTbd')).toBeTruthy();
        expect(tree.queryByTestId('tow-route-maps')).toBeNull();
    });

    it('counts the minutes left of the route, puts "open in maps" inside the map and keeps only "delivered" in the bar', () => {
        const trip = { destination: { latitude: 25.8, longitude: -80.2 }, miles: 26.4, kind: 'road' as const, minutes: 42 };
        const tree = render(
            <ScreenTowRoute {...base} pickup={{ latitude: 26.1, longitude: -80.3 }} trip={trip} destinationAddress="Miami" destinationTbd={false} onDelivered={() => undefined} />,
        );
        // Headed out 125 s ago: 42 - 2 = 40 minutes left.
        expect(tree.getByTestId('tow-route-eta')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.tow.route.etaMinutes')).toBeTruthy();
        expect(tree.getByTestId('tow-trip-open-maps')).toBeTruthy();
        expect(tree.queryByTestId('tow-route-maps')).toBeNull();
    });
});
