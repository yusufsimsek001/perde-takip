import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useSession } from '@/store/session';
import { useHydrated } from '@/store/store';
import { useSyncRunner } from '@/sync/runner';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrated = useHydrated();
  const status = useSession((s) => s.status);
  const init = useSession((s) => s.init);

  useEffect(() => init(), [init]);
  useSyncRunner();

  const loading = !hydrated || status === 'loading';

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const appReady = status === 'local' || status === 'ready';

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
        <Stack.Protected guard={appReady}>
          <Stack.Screen name="index" options={{ title: 'Perde Defteri' }} />
          <Stack.Screen name="musteri/yeni" options={{ title: 'Yeni müşteri' }} />
          <Stack.Screen name="musteri/[id]" options={{ title: 'Müşteri' }} />
          <Stack.Screen name="bildirimler" options={{ title: 'Bildirimler' }} />
          <Stack.Screen name="siparis/[id]" options={{ title: 'Sipariş' }} />
          <Stack.Screen name="tedarik/index" options={{ title: 'Tedarikçi siparişleri' }} />
          <Stack.Screen name="tedarik/[id]" options={{ title: 'Tedarikçi siparişi' }} />
          <Stack.Screen name="olcu/[addressId]" options={{ title: 'Ölçü' }} />
          <Stack.Screen name="ayarlar" options={{ title: 'Ayarlar' }} />
          <Stack.Screen name="ekip" options={{ title: 'Ekip ve şubeler' }} />
          <Stack.Screen name="cakismalar" options={{ title: 'Çakışan ölçüler' }} />
        </Stack.Protected>
        {/* Mağazalar gizlilik sayfasının girişsiz açılabilmesini ister. */}
        <Stack.Screen name="gizlilik" options={{ title: 'Gizlilik politikası' }} />
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="giris" options={{ title: 'Giriş', headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'noCompany'}>
          <Stack.Screen name="kurulum" options={{ title: 'Firma kurulumu' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
