import { render } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
    __esModule: true,
    default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: 1 }),
}));

import { TabletFrame } from '../TabletFrame';

describe('TabletFrame', () => {
    it('draws nothing around the app in a phone-sized window', () => {
        mockWidth = 390;
        const tree = render(<TabletFrame><Text>app</Text></TabletFrame>);
        expect(tree.getByText('app')).toBeTruthy();
        expect(tree.queryByTestId('tablet-frame')).toBeNull();
    });

    it('puts the app in a centred column in a tablet-sized window', () => {
        mockWidth = 1024;
        const tree = render(<TabletFrame><Text>app</Text></TabletFrame>);
        expect(tree.getByText('app')).toBeTruthy();
        expect(tree.getByTestId('tablet-frame')).toBeTruthy();
    });
});
