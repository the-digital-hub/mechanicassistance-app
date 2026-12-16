import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';

/** "Listening for new requests": a small chip whose dot breathes, so the empty feed feels alive. */
export function ListeningChip({ label }: { label: string }) {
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
        <View className="flex-row items-center self-center rounded-full" style={{ gap: 8, marginTop: 20, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#E8F7EF' }}>
            <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#12A150', opacity: pulse }} />
            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: '#0E7A3E' }}>{label}</Text>
        </View>
    );
}
