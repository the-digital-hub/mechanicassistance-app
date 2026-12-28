import { Stack } from 'expo-router';

/** The tow provider's setup screens each draw their own header; they live inside the tabs so the bottom bar stays under them. */
export default function TowingOnboardingLayout() {
    return (
        <Stack screenOptions={{ gestureEnabled: false, fullScreenGestureEnabled: false, headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="business" />
            <Stack.Screen name="base" />
            <Stack.Screen name="insurance" />
        </Stack>
    );
}
