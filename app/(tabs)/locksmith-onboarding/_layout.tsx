import { Stack } from 'expo-router';

import { ProviderVerticalProvider } from '@/lib/providers/vertical';

/**
 * The locksmith provider's setup. It is the tow provider's setup with its own words and its own kind of business: the same screens, read
 * here as `locksmith` (`useProviderVertical`), so the steps, the compliance rules and the review are one thing for both.
 */
export default function LocksmithOnboardingLayout() {
    return (
        <ProviderVerticalProvider vertical="locksmith">
            <Stack screenOptions={{ gestureEnabled: false, fullScreenGestureEnabled: false, headerShown: false }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="business" />
                <Stack.Screen name="base" />
                <Stack.Screen name="insurance" />
            </Stack>
        </ProviderVerticalProvider>
    );
}
