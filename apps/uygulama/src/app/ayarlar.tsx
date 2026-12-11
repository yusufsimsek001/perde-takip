import { formatCm, parseCm } from '@perde/core';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { router } from 'expo-router';

import { DeleteAccount } from '@/components/delete-account';
import { SubscriptionNotice } from '@/components/subscription-notice';
import { SyncBadge } from '@/components/sync-badge';
import { Button, Card, Muted, Notice, SectionTitle, TextField } from '@/components/ui';
import { ROLE_LABELS, backend } from '@/server';
import { useSession } from '@/store/session';
import { pendingCount, useStore } from '@/store/store';
import { colors, space } from '@/theme';

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const [threshold, setThreshold] = useState(formatCm(settings.measurement.skewThresholdCm));
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const membership = useSession((s) => s.membership);
  const signOut = useSession((s) => s.signOut);
  const pending = useStore(pendingCount);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner}>
      {status === 'local' ? (
        <Card>
          <SectionTitle>Bu cihazı kullanan</SectionTitle>
          <TextField
            label="Ölçüyü alan kişinin adı"
            value={settings.userName}
            testID="user-name"
            onChangeText={(t) => update({ userName: t })}
          />
          <Muted>
            Sunucu bağlantısı ayarlanmadığı için uygulama yerel modda: giriş yok, veriler yalnızca bu cihazda.
          </Muted>
        </Card>
      ) : (
        <Card>
          <SectionTitle right={<SyncBadge />}>Hesap</SectionTitle>
          <Muted>
            {membership?.fullName} · {user?.email}
          </Muted>
          <Muted>
            {membership?.companyName} · {membership?.roles.map((r) => ROLE_LABELS[r]).join(', ')}
          </Muted>
          <Muted>Sunucu: {backend?.name}</Muted>
          <SubscriptionNotice />
          {confirmSignOut ? (
            <>
              <Notice tone={pending > 0 ? 'danger' : 'info'}>
                {pending > 0
                  ? `${pending} kayıt henüz sunucuya gönderilmedi. Çıkış yaparsanız bu kayıtlar kaybolur. İnternete bağlanıp eşitlenmesini bekleyin.`
                  : 'Çıkışta bu cihazdaki firma verileri silinir; tekrar giriş yapınca sunucudan yeniden gelir.'}
              </Notice>
              <Button
                variant="danger"
                title={pending > 0 ? 'Yine de çıkış yap' : 'Çıkış yap'}
                onPress={() => void signOut()}
              />
              <Button variant="ghost" title="Vazgeç" onPress={() => setConfirmSignOut(false)} />
            </>
          ) : (
            <Button variant="secondary" title="Çıkış yap" onPress={() => setConfirmSignOut(true)} testID="sign-out" />
          )}
          <DeleteAccount />
        </Card>
      )}
      <Card>
        <SectionTitle>Ölçü kuralları</SectionTitle>
        <TextField
          label="Yamuk duvar uyarı eşiği (sol/sağ yükseklik farkı, cm)"
          value={threshold}
          inputMode="decimal"
          keyboardType="decimal-pad"
          onChangeText={(t) => {
            setThreshold(t);
            const r = parseCm(t);
            if (r.ok && r.value !== null) update({ measurement: { ...settings.measurement, skewThresholdCm: r.value } });
          }}
        />
        <Muted>
          Varsayılan pile oranları: tül {formatCm(settings.measurement.defaultPleatRatios.tul ?? null)}, fon{' '}
          {formatCm(settings.measurement.defaultPleatRatios.fon ?? null)}, güneşlik{' '}
          {formatCm(settings.measurement.defaultPleatRatios.gunesik ?? null)}. Her katmanda değiştirilebilir.
        </Muted>
      </Card>
      <Button variant="ghost" title="Gizlilik politikası" onPress={() => router.push('/gizlilik')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.lg },
});
