import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** The height the on-screen keyboard takes (0 while it is down): for a sheet that has to fit in what is left above it. */
export function useKeyboardHeight(): number {
    // A keyboard that is already up when the component mounts sends no "show" event: read it.
    const [height, setHeight] = useState(() => Keyboard.metrics()?.height ?? 0);
    useEffect(() => {
        const set = (e: { endCoordinates: { height: number } }) => setHeight(e.endCoordinates.height);
        const subs = [
            Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', set),
            // iOS: the "will" event is skipped when the keyboard is already moving (a field that takes the focus as a sheet opens): the "did" one catches it.
            ...(Platform.OS === 'ios' ? [Keyboard.addListener('keyboardDidShow', set)] : []),
            Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0)),
        ];
        const now = Keyboard.metrics();
        if (now) setHeight(now.height);
        return () => subs.forEach((s) => s.remove());
    }, []);
    return height;
}
