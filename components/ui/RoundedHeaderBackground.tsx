import { PILL_HEIGHT, ROUNDED_HEADER, TAB_BAR_HEIGHT } from '@/lib/ui/header';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * How far the fade reaches below the header: the same stretch the tab bar's fade shows above its pill (the bar's row above the pill, plus
 * the 14 points the fade starts above the row; see RoundedTabBar), so the top and the bottom melt the content in the same way.
 */
const FADE_HEIGHT = TAB_BAR_HEIGHT - PILL_HEIGHT + 14;

/**
 * Background of the native header: the rounded, lifted surface of lib/ui/header.ts (`headerBackground`). It fills the header, so its own
 * height is the header's real height (it reports it, the screens start from there). Under its lower edge the page melts away: what scrolls
 * up under the header fades out instead of being cut off by a line.
 */
export function RoundedHeaderBackground({ onHeight }: { onHeight?: (height: number) => void }) {
    return (
        <View style={[StyleSheet.absoluteFill, ROUNDED_HEADER, { marginBottom: 0 }]} onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
            <LinearGradient
                pointerEvents="none"
                // The tab bar's gradient (0 to 0.55 over the first half, to 1 at the end of a row 100 tall), seen from the pill up: it reaches about
                // 0.4 at the pill's edge and fades out going up. The same curve, upside down, under the header.
                colors={['rgba(246,248,252,0.41)', 'rgba(246,248,252,0.2)', 'rgba(246,248,252,0)']}
                locations={[0, 0.5, 1]}
                style={{ position: 'absolute', top: '100%', left: 0, right: 0, height: FADE_HEIGHT }}
            />
        </View>
    );
}
