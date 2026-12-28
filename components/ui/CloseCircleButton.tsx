import { X } from 'lucide-react-native';
import React from 'react';
import { StyleProp, TouchableOpacity, ViewStyle } from 'react-native';

/** The light grey of the circle behind every close X (cards, sheets, banners): the one tone, so no X is ever bare. */
export const CLOSE_CIRCLE_BG = '#EEF1F6';

type Props = {
    onPress: () => void;
    accessibilityLabel?: string;
    testID?: string;
    /** The circle's diameter; the X inside is a little over half of it. */
    size?: number;
    style?: StyleProp<ViewStyle>;
};

/**
 * The X that closes a card, a sheet or a banner at its top right: always inside a light grey circle (never a bare X), the size of the
 * other round buttons of the app (32). Place it with `style` (alignSelf, position, margin).
 */
export function CloseCircleButton({ onPress, accessibilityLabel, testID, size = 32, style }: Props) {
    return (
        <TouchableOpacity
            onPress={onPress}
            hitSlop={10}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            testID={testID}
            className="items-center justify-center"
            style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: CLOSE_CIRCLE_BG }, style]}
        >
            <X size={Math.round(size * 0.53)} color="#4B5563" />
        </TouchableOpacity>
    );
}
