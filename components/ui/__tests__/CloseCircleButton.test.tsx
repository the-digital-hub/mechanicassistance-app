import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { CLOSE_CIRCLE_BG, CloseCircleButton } from '@/components/ui/CloseCircleButton';

describe('CloseCircleButton', () => {
    it('is a light grey circle with the X inside, never a bare X', () => {
        const { getByTestId } = render(<CloseCircleButton onPress={() => undefined} testID="close" />);
        const style = getByTestId('close').props.style;
        const flat = Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
        expect(flat).toMatchObject({ width: 32, height: 32, borderRadius: 16, backgroundColor: CLOSE_CIRCLE_BG });
    });

    it('keeps the circle round at any size, and takes its place from the caller', () => {
        const { getByTestId } = render(<CloseCircleButton onPress={() => undefined} testID="close" size={28} style={{ position: 'absolute', top: -6, right: 6 }} />);
        const style = getByTestId('close').props.style;
        const flat = Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
        expect(flat).toMatchObject({ width: 28, height: 28, borderRadius: 14, position: 'absolute', top: -6, right: 6 });
    });

    it('presses', () => {
        const onPress = jest.fn();
        const { getByTestId } = render(<CloseCircleButton onPress={onPress} testID="close" accessibilityLabel="Close" />);
        fireEvent.press(getByTestId('close'));
        expect(onPress).toHaveBeenCalledTimes(1);
    });
});
