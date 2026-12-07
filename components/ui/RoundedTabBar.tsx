import { BottomTabBar, type BottomTabBarProps } from "expo-router/js-tabs";
import { usePathname } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { PAGE_BG, TAB_BAR_HEIGHT } from '@/lib/ui/header';
import { setTabBarHidden, useTabBarFooter, useTabBarHidden } from '@/lib/ui/tabBarVisibility';
import { useTranslation } from 'react-i18next';

/** Screens that end in a fixed white footer (the wizard steps, the quote and check-in flows), and the ones with a white page of their own. */
const WHITE_PATHS = /^\/(request-assistance(\/.+)?|assist\/scheduled.*|dashboard\/filter|privacy|appointments\/check-in.*|addresses.*)$/;

/**
 * The main tabs: here the bar floats over the content (transparent row, the page scrolls under it and shows through blurred). Every other screen
 * keeps the bar in its own row, because they end in a fixed footer that must sit above it.
 */
const OVERLAY_PATHS = /^\/(dashboard|assist|appointments|notifications|membership|payments|payment-cards|payment-activity|vehicle-vault|personal-info|promotions|settings(\/language)?)?$/;

/** How far the fade starts above the bar, so the content melts into the page instead of ending in a line. */
const FADE_REACH = 14;

/** Room a screen on a main tab leaves at the end of its content, so the last item can be scrolled above the floating bar. */
export function useTabBarInset(): number {
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const hidden = useTabBarHidden();
    const footer = useTabBarFooter();
    if (!OVERLAY_PATHS.test(pathname) || footer) return 0;
    // With the bar tucked away only its little handle is left: the end of the content comes down with it instead of leaving an empty band.
    return hidden ? TIP_HEIGHT : TAB_BAR_HEIGHT + (Platform.OS === 'android' ? insets.bottom : 0);
}

/** Height of what stays when the bar is tucked away: just a handle at the very edge. */
const TIP_HEIGHT = 12;

/** How long the bar takes to go down or come up. */
const SLIDE_MS = 260;

const SHADOW = {
    shadowColor: '#0B1F5C',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 16,
} as const;

/**
 * The bottom tab bar, attached to the edge with rounded top corners. What shows behind those two small corners is the backdrop of this row:
 * white under a white fixed footer (so the footer's white carries into the bar with no notch) and the page colour elsewhere.
 *
 * Scrolling down a list slides the bar down and leaves a small handle; scrolling up, tapping the handle or changing screen slides it back.
 * The row shrinks with it, so the screen above grows into the freed room in the same movement.
 */
export function RoundedTabBar(props: BottomTabBarProps) {
    const { t } = useTranslation();
    const pathname = usePathname();
    const hidden = useTabBarHidden();
    // On Android (edge-to-edge) the system buttons / gesture bar sit over the bottom of the screen: the bar grows by their height, so its icons stay above them. iOS's 88 already includes it.
    const insets = useSafeAreaInsets();
    const bottomInset = Platform.OS === 'android' ? insets.bottom : 0;
    const fullHeight = TAB_BAR_HEIGHT + bottomInset;
    const footer = useTabBarFooter();
    const overlay = OVERLAY_PATHS.test(pathname) && !footer;
    const backdrop = WHITE_PATHS.test(pathname) ? '#FFFFFF' : PAGE_BG;

    // 0 = the whole bar, 1 = only the handle.
    const progress = useSharedValue(hidden ? 1 : 0);
    useEffect(() => {
        progress.value = withTiming(hidden ? 1 : 0, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) });
    }, [hidden, progress]);

    // A new screen always starts with the bar in view.
    useEffect(() => {
        setTabBarHidden(false);
    }, [pathname]);

    const row = useAnimatedStyle(() => ({ height: interpolate(progress.value, [0, 1], [fullHeight, TIP_HEIGHT]) }));
    const tip = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0.4, 1], [0, 1], 'clamp') }));

    // A screen that asks for no tab bar (the video call is full screen) gets no row either: it would show as an empty strip under it.
    const focusedRoute = props.state.routes[props.state.index];
    const focusedStyle = StyleSheet.flatten(props.descriptors[focusedRoute.key]?.options.tabBarStyle) as { display?: string } | undefined;
    if (focusedStyle?.display === 'none') return null;

    return (
        <Animated.View style={[overlay ? { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'transparent' } : { backgroundColor: backdrop }, row]}>
            {/* What scrolls under the bar melts into the page colour below it (like Uber's bar): transparent at the top, the page colour at the bottom. */}
            {overlay && !hidden ? (
                <LinearGradient
                    pointerEvents="none"
                    colors={['rgba(246,248,252,0)', 'rgba(246,248,252,0.55)', 'rgba(246,248,252,0.9)', 'rgba(246,248,252,1)']}
                    locations={[0, 0.5, 0.82, 1]}
                    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: fullHeight + FADE_REACH }}
                />
            ) : null}
            {/* The bar keeps its full height and hangs from the top of the row: as the row shrinks, it slides down and out of the screen. */}
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: fullHeight }} pointerEvents={hidden ? 'none' : 'auto'}>
                <BottomTabBar {...props} />
            </View>
            <Animated.View
                pointerEvents={hidden ? 'auto' : 'none'}
                style={[
                    { position: 'absolute', top: 0, left: 0, right: 0, height: TIP_HEIGHT, backgroundColor: '#FFFFFF', borderTopLeftRadius: 12, borderTopRightRadius: 12, ...SHADOW },
                    tip,
                ]}
            >
                <TouchableOpacity
                    onPress={() => setTabBarHidden(false)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={t('a11y.showNavigation')}
                    hitSlop={{ top: 22, bottom: 0, left: 60, right: 60 }}
                    style={{ height: TIP_HEIGHT, alignItems: 'center' }}
                    testID="tab-bar-tip"
                >
                    <View style={{ width: 30, height: 3, borderRadius: 2, backgroundColor: '#C9D3E6', marginTop: 4 }} />
                </TouchableOpacity>
            </Animated.View>
        </Animated.View>
    );
}
