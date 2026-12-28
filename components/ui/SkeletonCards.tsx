import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

/** One pulsing grey bar. */
function Bar({ width, height = 14, radius = 7, pulse }: { width: number | `${number}%`; height?: number; radius?: number; pulse: Animated.Value }) {
    return <Animated.View style={{ width, height, borderRadius: radius, backgroundColor: '#E3E9F5', opacity: pulse }} />;
}

/**
 * What a list of cards looks like before its data arrives: the cards' own shape, pulsing softly, so the screen keeps its layout
 * and nothing jumps when the real cards take their place (a spinner in the middle of an empty screen did the opposite).
 */
export function SkeletonCards({ count = 3 }: { count?: number }) {
    const pulse = useRef(new Animated.Value(0.45)).current;
    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
                Animated.timing(pulse, { toValue: 0.45, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [pulse]);

    return (
        <View style={{ gap: 14 }} testID="skeleton-cards" accessibilityRole="progressbar">
            {Array.from({ length: count }, (_, i) => (
                <View key={i} style={{ backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#EEF2FA', padding: 16, gap: 14 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Animated.View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#E3E9F5', opacity: pulse }} />
                        <View style={{ flex: 1, gap: 8 }}>
                            <Bar width="45%" height={12} pulse={pulse} />
                            <Bar width="70%" height={16} pulse={pulse} />
                        </View>
                    </View>
                    <Bar width="38%" height={26} radius={13} pulse={pulse} />
                    <View style={{ gap: 10 }}>
                        <Bar width="90%" pulse={pulse} />
                        <Bar width="65%" pulse={pulse} />
                    </View>
                    <Bar width="100%" height={48} radius={14} pulse={pulse} />
                </View>
            ))}
        </View>
    );
}
