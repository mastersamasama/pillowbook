import '@/global.css';
import '@/lib/anim-css-interop';

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme as useNwColorScheme } from 'nativewind';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableScreens } from 'react-native-screens';

import { RootErrorBoundary } from '@/components/RootErrorBoundary';
import { ToastHost } from '@/components/ui/Toast';
import { Palette } from '@/constants/theme';
import { useLanguagePref, useThemePref } from '@/db/hooks';
import { init, isReady } from '@/db/store';
import i18n, { resolveLang } from '@/i18n';
import { useInstallGlobalHandlers } from '@/lib/errorHandlers';

// On web, react-native-screens does not reliably hide inactive bottom-tab screens
// (they stack on top of each other). Falling back to the JS ResourceSavingView path
// (display:none toggling) fixes it. Native keeps native screen optimizations.
if (Platform.OS === 'web') enableScreens(false);

// Hold the native splash up until the app is actually ready (DB loaded, first frame laid out).
// Without this, expo auto-hides the splash the moment the JS bundle loads and cross-fades the
// green splash into the still-initializing dark UI — a muddy, ghosted transition. Holding it lets
// us reveal a FINISHED screen cleanly. `.catch` swallows the "already prevented/hidden" reject.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useInstallGlobalHandlers();
  const systemScheme = useColorScheme();
  const themePref = useThemePref();
  // Tell NativeWind which scheme to render so dark: variants follow the user's chosen theme,
  // not just the device's. 'system' falls back to the device scheme.
  const { setColorScheme } = useNwColorScheme();
  useEffect(() => {
    setColorScheme(themePref);
  }, [themePref, setColorScheme]);

  const effective = themePref === 'system' ? systemScheme : themePref;
  const dark = effective === 'dark';
  const [ready, setReady] = useState(isReady());
  const lang = useLanguagePref();

  useEffect(() => {
    // Even if init rejects, flip ready so the splash is dismissed (the RootErrorBoundary / empty
    // store handles the failure) — never leave the user stuck staring at the splash.
    init()
      .then(() => setReady(true))
      .catch(() => setReady(true));
  }, []);

  // Reveal the app once ready: keep the native splash up (preventAutoHideAsync) through DB init so it
  // hands off to a fully-laid-out Library. The native splash icon is the app's house-book logo, which
  // Android 12 reveals with its own built-in animation — a custom JS overlay can't reliably sit above
  // the OS splash exit on Android 12, so we let the OS animate the branded icon instead.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => {
    i18n.changeLanguage(resolveLang(lang));
  }, [lang]);

  const headerBg = dark ? Palette.paperDark : Palette.paper;
  const headerTint = dark ? Palette.inkDark : Palette.ink;

  // Theme fade-through: switching theme would otherwise hard-cut every surface at once.
  // On a dark-flip we flash a veil in the NEW theme's paper color at full opacity, then fade
  // it out (~280 ms) to reveal the already-switched UI — old → flat color → new.
  // Static styles only (no className on Animated.View, pit-nativewind-reanimated-classname-strip)
  // and opacity starts at 0, so a silently-failing worklet degrades to "no animation", never
  // to "screen covered" (see Scanner reticle incident, 2026-06-11).
  const veil = useSharedValue(0);
  const prevDark = useRef(dark);
  useEffect(() => {
    if (prevDark.current === dark) return;
    prevDark.current = dark;
    veil.value = 1;
    veil.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.quad) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark]);
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <View className="flex-1 bg-paper dark:bg-paper-dark">
          {!ready ? (
            // Matches the native splash color (#E2E3DF from app.json — the logo tile cream) + a dark
            // spinner (visible on the light bg), so if the splash ever hides before `ready` this
            // fallback is the same color, not a jarring flash. In practice the held splash covers it.
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E3DF' }}>
              <ActivityIndicator size="large" color="#2E5E4E" />
            </View>
          ) : (
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: headerBg },
                headerTintColor: headerTint,
                headerTitleStyle: { fontWeight: '700', fontFamily: 'Georgia' },
                contentStyle: { backgroundColor: headerBg },
                // Hide the default 1px bottom border under the header — visually
                // jarring in dark mode where it reads as a thin light line.
                headerShadowVisible: false,
                animation: 'slide_from_right',
                animationDuration: 240,
              }}>
              <Stack.Screen name="index" options={{ title: 'Library' }} />
              <Stack.Screen name="settings" options={{ headerShown: false }} />
              <Stack.Screen name="book/new" options={{ title: 'Add Book', presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="book/[id]" options={{ title: 'Book' }} />
              <Stack.Screen name="lookup" options={{ title: 'Find a Book', presentation: 'modal', animation: 'slide_from_bottom' }} />
            </Stack>
          )}
            <StatusBar style={dark ? 'light' : 'dark'} />
            <ToastHost />
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: headerBg }, veilStyle]}
            />
          </View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}
