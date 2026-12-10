import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { Button, Card, Muted, Notice, TextField } from '@/components/ui';
import { addressesOf, searchCustomers, useStore } from '@/store/store';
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
  const loadSample = useStore((s) => s.loadSample);
  const results = useMemo(() => searchCustomers(data, query), [data, query]);
  const isEmpty = Object.keys(data.customers).length === 0;

  return (
    <View style={styles.page}>
      <View style={styles.inner}>
        {!data.settings.userName ? (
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
          <Button title="+ Yeni müşteri" onPress={() => router.push('/musteri/yeni')} testID="new-customer" />
          <Button title="Ayarlar" variant="secondary" onPress={() => router.push('/ayarlar')} />
        </View>

        {isEmpty ? (
          <Card style={{ alignItems: 'flex-start' }}>
            <Text style={styles.emptyTitle}>Henüz müşteri yok</Text>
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

const styles = StyleSheet.create({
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
