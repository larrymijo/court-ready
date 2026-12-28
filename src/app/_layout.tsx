import { router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DialogHost } from '@/components/DialogHost';
import { IconButton } from '@/components/ui';
import { RestSignal } from '@/components/workout/RestTimer';
import { registerServiceWorker } from '@/lib/serviceWorker';
import { applyWebPolish } from '@/lib/webPolish';
import { useHydrated } from '@/store/useStore';
import { C, navTheme, T } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

SplashScreen.preventAutoHideAsync().catch(() => {});
applyWebPolish();
registerServiceWorker();

/**
 * Back button for the web app's title bar: a full 44 px target in place of the stock 30 px one.
 * If there's no screen to go back to, it goes to Today.
 */
function WebBackButton({ canGoBack }: { canGoBack?: boolean }) {
  return (
    <IconButton
      plain
      icon="chevron-back"
      size={24}
      label={canGoBack ? 'Back' : 'Back to Today'}
      onPress={() => (canGoBack ? router.back() : router.replace('/'))}
    />
  );
}

export default function RootLayout() {
  const hydrated = useHydrated();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(C.bg).catch(() => {});
  }, []);

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [hydrated]);

  if (!hydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        <RestSignal />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerTintColor: C.text,
            headerTitleStyle: { fontSize: T.button.fontSize, fontWeight: T.button.fontWeight },
            headerTitleAlign: 'center',
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            // The phone apps keep their own system back button.
            headerLeft: Platform.OS === 'web' ? WebBackButton : undefined,
            contentStyle: { backgroundColor: C.bg },
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="workout" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="sport" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="log-sport" options={{ title: 'Log a past session' }} />
          <Stack.Screen name="check-in" options={{ headerShown: false }} />
          <Stack.Screen name="meals" options={{ title: 'Your meals' }} />
          <Stack.Screen name="routine/[id]" options={{ title: '' }} />
          <Stack.Screen name="plans/index" options={{ title: 'Plans' }} />
          <Stack.Screen name="plans/[id]/index" options={{ title: 'Plan' }} />
          <Stack.Screen name="plans/[id]/[workoutId]" options={{ title: '' }} />
          <Stack.Screen name="plans/new" options={{ title: 'New plan' }} />
          <Stack.Screen name="plans/editor/week" options={{ title: 'Draft plan' }} />
          <Stack.Screen name="plans/editor/options" options={{ title: 'Plan options' }} />
          <Stack.Screen name="plans/editor/day" options={{ title: 'Day' }} />
          <Stack.Screen name="plans/editor/copy-day" options={{ title: 'Copy day' }} />
          <Stack.Screen name="plans/editor/add-session" options={{ title: 'Add session' }} />
          <Stack.Screen name="plans/editor/gym" options={{ title: 'Workout' }} />
          <Stack.Screen name="plans/editor/exercise" options={{ title: 'Exercise' }} />
          <Stack.Screen name="plans/editor/sport" options={{ title: 'Sport' }} />
          <Stack.Screen name="plans/editor/saved" options={{ title: 'Saved' }} />
          <Stack.Screen name="exercise/new" options={{ title: '' }} />
          <Stack.Screen name="exercise/[id]" options={{ title: '' }} />
          <Stack.Screen name="history/index" options={{ title: 'History' }} />
          <Stack.Screen name="history/[id]" options={{ title: '' }} />
          <Stack.Screen name="guide/[slug]" options={{ title: '' }} />
          <Stack.Screen name="exercises" options={{ title: 'Exercises' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        </Stack>
        <DialogHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
