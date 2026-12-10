import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useHydrated } from '@/store/store';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrated = useHydrated();

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [hydrated]);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: 'Geri',
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Perde Defteri' }} />
        <Stack.Screen name="musteri/yeni" options={{ title: 'Yeni müşteri' }} />
        <Stack.Screen name="musteri/[id]" options={{ title: 'Müşteri' }} />
        <Stack.Screen name="olcu/[addressId]" options={{ title: 'Ölçü' }} />
        <Stack.Screen name="ayarlar" options={{ title: 'Ayarlar' }} />
      </Stack>
    </>
  );
}
