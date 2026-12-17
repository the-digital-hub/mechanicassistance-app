import { render } from '@testing-library/react-native';
import React from 'react';

import { EmptyRequestsCard } from '../EmptyRequestsCard';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

describe('EmptyRequestsCard', () => {
    it('says what it means, and that the app is listening while the provider is available', () => {
        const tree = render(<EmptyRequestsCard testID="empty" title="No requests right now" body="New jobs near you appear here." listeningLabel="Listening for new requests" />);
        expect(tree.getByTestId('empty')).toBeTruthy();
        expect(tree.getByText('No requests right now')).toBeTruthy();
        expect(tree.getByText('New jobs near you appear here.')).toBeTruthy();
        expect(tree.getByText('Listening for new requests')).toBeTruthy();
    });

    it('leaves the listening pill out when the provider is not available', () => {
        const tree = render(<EmptyRequestsCard title="No requests right now" body="You will not get new ones while offline." listeningLabel={null} />);
        expect(tree.queryByText('Listening for new requests')).toBeNull();
    });
});
