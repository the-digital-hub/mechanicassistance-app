import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { AdditionalServiceRow } from '../OwnerHomeBlocks';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/hooks/useKeyboardHeight', () => ({ useKeyboardHeight: () => 0 }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }));

const Icon = () => <Text>icon</Text>;

describe('AdditionalServiceRow', () => {
    it('shows the service with its line and the quiet badge, and opens it on press', () => {
        const onPress = jest.fn();
        const tree = render(<AdditionalServiceRow icon={Icon} title="Towing" subtitle="A tow truck to move your vehicle." badge="New" onPress={onPress} testID="row" />);
        expect(tree.getByText('Towing')).toBeTruthy();
        expect(tree.getByText('A tow truck to move your vehicle.')).toBeTruthy();
        expect(tree.getByText('New')).toBeTruthy();
        fireEvent.press(tree.getByTestId('row'));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('has no badge unless one is given', () => {
        const tree = render(<AdditionalServiceRow icon={Icon} title="Locksmith" onPress={() => undefined} />);
        expect(tree.queryByText('New')).toBeNull();
    });
});
