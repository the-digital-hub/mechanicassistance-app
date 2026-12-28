import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';

/**
 * "Listening for new requests": a small chip whose dot breathes, so the empty feed feels alive.
 * `compact`: for the card that sits beside its icon: the chip hugs the left of the text and sits closer to it.
 */
export function ListeningChip({ label, compact = false }: { label: string; compact?: boolean }) {
    const pulse = useRef(new Animated.Value(0.35)).current;
    useEffect(() => {
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [pulse]);
    return (
        <View className={`flex-row items-center rounded-full ${compact ? 'self-start' : 'self-center'}`} style={{ gap: 8, marginTop: compact ? 10 : 20, paddingHorizontal: 14, paddingVertical: compact ? 6 : 8, backgroundColor: '#E8F7EF' }}>
            <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#12A150', opacity: pulse }} />
            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: '#0E7A3E' }}>{label}</Text>
        </View>
    );
}
