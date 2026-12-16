import { useUser } from '@/context/UserContext';
import { isProviderUser } from '@/lib/roles/activeRole';
import { Redirect, Stack } from 'expo-router';

// See app/(tabs)/appointments/_layout.tsx.
export const unstable_settings = { anchor: 'index' };

export default function AssistLayout() {
  const { user } = useUser();

  // The request feed and its detail are provider screens (the technician's and the tow provider's, whose role can still be the owner's
  // while the tow mode is local). Hiding the tab is not enough: a customer can still land here through navigation, so send them home.
  if (user && !isProviderUser(user)) return <Redirect href="/(tabs)/dashboard" />;

  return (
    <Stack
      screenOptions={{ gestureEnabled: false, fullScreenGestureEnabled: false,
        headerShown: false,
      }}
    />
  );
}
