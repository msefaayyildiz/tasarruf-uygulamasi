import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { DialogHost } from '@/components/Dialog';
import { SessionGate } from '@/components/Session';
import { ToastHost } from '@/components/Toast';
import { useIsWide } from '@/hooks/useIsWide';
import { useStore } from '@/store/useStore';
import { useTheme } from '@/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const hydrated = useStore((s) => s.hydrated);
  const { scheme, c } = useTheme();
  const isWide = useIsWide();
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  // Font yüklenemezse sistem fontuyla devam edilir; uygulama açılmayı beklemez.
  const ready = hydrated && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  // Geniş ekranda (masaüstü tarayıcı) form ekranları ortada, sınırlı genişlikte gösterilir.
  const formScreen = isWide
    ? { presentation: 'modal' as const, contentStyle: { backgroundColor: c.bg, width: '100%' as const, maxWidth: 640, alignSelf: 'center' as const } }
    : { presentation: 'modal' as const };

  const navTheme = {
    ...base,
    colors: { ...base.colors, background: c.bg, card: c.surface, text: c.text, border: c.border, primary: c.accent },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <SessionGate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="tx/new" options={formScreen} />
        <Stack.Screen name="tx/[id]" options={formScreen} />
        <Stack.Screen name="invest/transfer" options={formScreen} />
        <Stack.Screen name="invest/trade" options={formScreen} />
        <Stack.Screen name="invest/edit" options={formScreen} />
        <Stack.Screen name="invest/[symbol]" />
      </Stack>
      </SessionGate>
      <DialogHost />
      <ToastHost />
    </ThemeProvider>
  );
}
