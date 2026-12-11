import { isLate, isOpen, toDay } from '@perde/core';
import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { SubscriptionNotice } from '@/components/subscription-notice';
import { SyncBadge } from '@/components/sync-badge';
import { backend } from '@/server';
import { useNotifications } from '@/store/notifications';
import { Button, Card, Muted, Notice, TextField } from '@/components/ui';
import { usePermissions, useSession } from '@/store/session';
import { addressesOf, searchCustomers, useStore } from '@/store/store';
import { useSyncStatus } from '@/sync/engine';
import { colors, radius, space } from '@/theme';

export default function CustomersScreen() {
  const [query, setQuery] = useState('');
  const data = useStore(
    useShallow((s) => ({
      customers: s.customers,
      addresses: s.addresses,
      rooms: s.rooms,
      windows: s.windows,
      settings: s.settings,
    })),
  );
  const supplierSummary = useStore(
    useShallow((s) => {
      const today = toDay(new Date());
      let open = 0;
      let late = 0;
      for (const o of Object.values(s.supplierOrders)) {
        if (o.deletedAt || !isOpen(o)) continue;
        open++;
        if (isLate(o, today)) late++;
      }
      return { open, late };
    }),
  );
  const loadSample = useStore((s) => s.loadSample);
  const results = useMemo(() => searchCustomers(data, query), [data, query]);
  const isEmpty = Object.keys(data.customers).length === 0;
  const status = useSession((s) => s.status);
  const membership = useSession((s) => s.membership);
  const perms = usePermissions();
  const lastConflicts = useSyncStatus((s) => s.lastConflicts);
  const local = status === 'local';

  if (!perms.canReadCustomers) {
    return (
      <View style={styles.page}>
        <View style={styles.inner}>
          <Header companyName={membership?.companyName} fullName={membership?.fullName} />
          <Notice tone="info">
            Atölye rolündeki kullanıcılar müşteri ve ölçü bilgilerini görmez. İş emri ekranı sonraki sürümde gelecek.
          </Notice>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <View style={styles.inner}>
        <Header companyName={membership?.companyName} fullName={membership?.fullName} />
        <SubscriptionNotice compact />
        {lastConflicts > 0 ? (
          <Notice tone="warn">
            Gönderdiğiniz {lastConflicts} kayıt, siz düzenlerken başka biri tarafından da değiştirilmiş. Sizin
            değerleriniz kaybolmadı; işletme sahibi / satış onayına gönderildi.
          </Notice>
        ) : null}
        {local && !data.settings.userName ? (
          <Pressable onPress={() => router.push('/ayarlar')}>
            <Notice tone="info">Ölçüyü alan kişinin adını girmek için dokunun (Ayarlar).</Notice>
          </Pressable>
        ) : null}
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <TextField
              placeholder="Telefon veya isimle ara"
              value={query}
              onChangeText={setQuery}
              testID="search"
              autoCorrect={false}
            />
          </View>
          {perms.canWriteMeasurements ? (
            <Button title="+ Yeni müşteri" onPress={() => router.push('/musteri/yeni')} testID="new-customer" />
          ) : null}
        </View>
        <View style={styles.navRow}>
          <Button
            small
            variant={supplierSummary.late > 0 ? 'danger' : 'secondary'}
            title={
              supplierSummary.late > 0
                ? `Tedarikçi siparişleri (${supplierSummary.late} gecikti)`
                : `Tedarikçi siparişleri${supplierSummary.open > 0 ? ` (${supplierSummary.open})` : ''}`
            }
            testID="supplier-orders"
            onPress={() => router.push('/tedarik')}
          />
          {perms.canManageTeam ? (
            <Button small variant="secondary" title="Ekip ve şubeler" onPress={() => router.push('/ekip')} />
          ) : null}
          {perms.canSeeConflicts ? (
            <Button small variant="secondary" title="Çakışan ölçüler" onPress={() => router.push('/cakismalar')} />
          ) : null}
          <Button small variant="secondary" title="Ayarlar" onPress={() => router.push('/ayarlar')} />
        </View>

        {isEmpty ? (
          <Card style={{ alignItems: 'flex-start' }}>
            <Text style={styles.emptyTitle}>Henüz müşteri yok</Text>
            {local ? (
              <>
                <Muted>“Yeni müşteri” ile başlayın ya da ekranı denemek için örnek bir müşteri ekleyin.</Muted>
                <Button
                  variant="secondary"
                  title="Örnek müşteri ekle"
                  testID="load-sample"
                  onPress={() => {
                    const id = loadSample();
                    router.push(`/musteri/${id}`);
                  }}
                />
              </>
            ) : (
              <Muted>“Yeni müşteri” ile başlayın. Ekibin eklediği müşteriler burada otomatik görünür.</Muted>
            )}
          </Card>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ gap: space.sm, paddingBottom: space.xl }}
            ListEmptyComponent={<Muted>“{query}” için sonuç yok.</Muted>}
            renderItem={({ item }) => {
              const addrs = addressesOf(data, item.id);
              return (
                <Link href={`/musteri/${item.id}`} asChild>
                  <Pressable style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.name}>{item.name}</Text>
                      <Muted>
                        {item.phones.join(', ') || 'Telefon yok'}
                        {addrs.length > 0 ? ` · ${addrs.length} adres` : ''}
                      </Muted>
                    </View>
                    <Text style={styles.chevron}>›</Text>
                  </Pressable>
                </Link>
              );
            }}
          />
        )}
      </View>
    </View>
  );
}

function Header({ companyName, fullName }: { companyName?: string; fullName?: string }) {
  const unread = useNotifications((s) => s.unread);
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {companyName ? <Text style={styles.company}>{companyName}</Text> : null}
        {fullName ? <Muted>{fullName}</Muted> : null}
      </View>
      {backend && companyName ? (
        <Pressable
          testID="notifications"
          accessibilityLabel={unread > 0 ? `${unread} yeni bildirim` : 'Bildirimler'}
          onPress={() => router.push('/bildirimler')}
          style={styles.bell}
        >
          <Text style={{ fontSize: 22 }}>🔔</Text>
          {unread > 0 ? (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      <SyncBadge />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  company: { fontSize: 18, fontWeight: '700', color: colors.text },
  navRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  page: { flex: 1, backgroundColor: colors.bg },
  inner: { flex: 1, width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.lg },
  topRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center', flexWrap: 'wrap' },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
  },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  chevron: { fontSize: 28, color: colors.textMuted },
});
