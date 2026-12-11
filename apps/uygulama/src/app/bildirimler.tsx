import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Muted } from '@/components/ui';
import { useNotifications } from '@/store/notifications';
import { colors, radius, space } from '@/theme';

function when(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Bildirimler: açılınca okunmuşlar işaretlenir; dokununca ilgili kayıt açılır. */
export default function NotificationsScreen() {
  const items = useNotifications((s) => s.items);
  const refresh = useNotifications((s) => s.refresh);
  const markAllRead = useNotifications((s) => s.markAllRead);

  useEffect(() => {
    void refresh().then(() => markAllRead());
  }, [refresh, markAllRead]);

  return (
    <View style={styles.page}>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.inner}
        ListEmptyComponent={
          <Muted>
            Henüz bildirim yok. Ekipten biri tedarikçi siparişini “Yolda” (kargoya verildi) ya da “Geldi” yapınca
            burada görünür.
          </Muted>
        }
        renderItem={({ item }) => (
          <Pressable
            style={[styles.row, !item.readAt && styles.unread]}
            onPress={() => item.link && router.push(item.link as Href)}
          >
            <Text style={styles.icon}>{item.kind === 'supplier_order_arrived' ? '📦' : '🚚'}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{item.title}</Text>
              {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
              <Muted>{when(item.createdAt)}</Muted>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  inner: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.sm },
  row: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
  },
  unread: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  icon: { fontSize: 22 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.text },
});
