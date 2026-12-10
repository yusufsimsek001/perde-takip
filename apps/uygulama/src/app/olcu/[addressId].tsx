import { checkWindow, type WindowMeasurement, type WindowType } from '@perde/core';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button, Muted, Notice, StatusBadge, TextField } from '@/components/ui';
import { WindowEditor } from '@/components/window-editor';
import { usePermissions, useSession } from '@/store/session';
import { roomsOf, useStore, windowsOf } from '@/store/store';
import { colors, radius, space } from '@/theme';

/** Tablet/bilgisayar: sol sütun oda/pencere listesi. Telefon: liste üstte yatay kayar. */
const SIDEBAR_BREAKPOINT = 820;
/** Çizim ve alanlar yan yana. */
const TWO_COLUMN_BREAKPOINT = 1200;

export default function MeasureScreen() {
  const { addressId, pencere } = useLocalSearchParams<{ addressId: string; pencere?: string }>();
  const { width } = useWindowDimensions();
  const address = useStore((s) => s.addresses[addressId]);
  const customer = useStore((s) => (address ? s.customers[address.customerId] : undefined));
  const userName = useStore((s) => s.settings.userName);
  const settings = useStore((s) => s.settings.measurement);
  const roomMap = useStore((s) => s.rooms);
  const windowMap = useStore((s) => s.windows);
  const rooms = useMemo(() => roomsOf({ rooms: roomMap }, addressId), [roomMap, addressId]);
  const windowsByRoom = useMemo(() => {
    const out: Record<string, WindowMeasurement[]> = {};
    for (const r of rooms) out[r.id] = windowsOf({ windows: windowMap }, r.id);
    return out;
  }, [rooms, windowMap]);
  const addWindow = useStore((s) => s.addWindow);
  const addRoom = useStore((s) => s.addRoom);
  const removeWindow = useStore((s) => s.removeWindow);
  const canWrite = usePermissions().canWriteMeasurements;
  const local = useSession((s) => s.status === 'local');

  const allWindows = useMemo(() => rooms.flatMap((r) => windowsByRoom[r.id] ?? []), [rooms, windowsByRoom]);
  const selected = allWindows.find((w) => w.id === pencere) ?? allWindows[0];

  const select = (id: string) => router.setParams({ pencere: id });

  const add = (roomId: string, type: WindowType = 'normal') => select(addWindow(roomId, type));

  if (!address) {
    return (
      <View style={{ padding: space.lg }}>
        <Muted>Adres bulunamadı.</Muted>
      </View>
    );
  }

  const wide = width >= SIDEBAR_BREAKPOINT;
  const twoColumn = width >= TWO_COLUMN_BREAKPOINT;
  const done = allWindows.filter((w) => checkWindow(w, settings).status === 'complete').length;
  const title = `${customer?.name ?? ''} – ${address.label}`;

  const list = (
    <View style={{ gap: space.md }}>
      <Muted>
        {done}/{allWindows.length} pencere tamam
      </Muted>
      {rooms.map((r) => (
        <View key={r.id} style={{ gap: space.xs }}>
          <Text style={styles.roomName}>{r.name}</Text>
          {(windowsByRoom[r.id] ?? []).map((w) => (
            <WindowListItem key={w.id} window={w} selected={selected?.id === w.id} onPress={() => select(w.id)} />
          ))}
          {canWrite ? <View style={styles.wrap}>
            <Button small variant="ghost" title="+ Pencere" onPress={() => add(r.id, 'normal')} />
            <Button small variant="ghost" title="+ Balkon kapısı" onPress={() => add(r.id, 'balcony_door')} />
            <Button small variant="ghost" title="+ Cam balkon" onPress={() => add(r.id, 'glass_balcony')} />
          </View> : null}
        </View>
      ))}
      {canWrite ? <QuickRoom onAdd={(name) => addRoom(addressId, name)} /> : null}
    </View>
  );

  const editor = selected ? (
    <View style={{ gap: space.lg }}>
      {!canWrite ? <Notice tone="info">Ölçüleri yalnızca görüntüleyebilirsiniz.</Notice> : null}
      {local && !userName ? (
        <Pressable onPress={() => router.push('/ayarlar')}>
          <Notice tone="warn">Ölçüyü alan kişinin adı girilmemiş. Girmek için dokunun.</Notice>
        </Pressable>
      ) : null}
      <View pointerEvents={canWrite ? 'auto' : 'none'}>
        <WindowEditor key={selected.id} window={selected} wide={twoColumn} />
      </View>
      {canWrite ? (
        <Button
          variant="danger"
          title="Bu pencereyi sil"
          onPress={() => {
            removeWindow(selected.id);
            router.setParams({ pencere: undefined });
          }}
        />
      ) : null}
    </View>
  ) : (
    <View style={{ gap: space.md }}>
      <Muted>Bu adreste henüz pencere yok. Önce bir oda ekleyin, sonra “+ Pencere” ile başlayın.</Muted>
      {!wide ? list : null}
    </View>
  );

  if (wide) {
    return (
      <View style={styles.split}>
        <Stack.Screen options={{ title }} />
        <ScrollView style={styles.sidebar} contentContainerStyle={{ padding: space.lg }}>
          {list}
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
          {editor}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title }} />
      {allWindows.length > 0 ? (
        <ScrollView horizontal style={styles.phoneBar} contentContainerStyle={styles.phoneBarInner} showsHorizontalScrollIndicator={false}>
          {rooms.flatMap((r) =>
            (windowsByRoom[r.id] ?? []).map((w) => (
              <Pressable
                key={w.id}
                onPress={() => select(w.id)}
                style={[styles.chip, selected?.id === w.id && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected?.id === w.id && { color: colors.primaryText }]} numberOfLines={1}>
                  {r.name} · {w.name}
                </Text>
                <StatusDot status={checkWindow(w, settings).status} />
              </Pressable>
            )),
          )}
        </ScrollView>
      ) : null}
      <ScrollView contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
        {editor}
        {selected ? (
          <View style={{ marginTop: space.xl, gap: space.md }}>
            <Text style={styles.roomName}>Odalar ve pencereler</Text>
            {list}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function WindowListItem({
  window: w,
  selected,
  onPress,
}: {
  window: WindowMeasurement;
  selected: boolean;
  onPress: () => void;
}) {
  const settings = useStore((s) => s.settings.measurement);
  const status = checkWindow(w, settings).status;
  return (
    <Pressable onPress={onPress} style={[styles.item, selected && styles.itemSelected]}>
      <Text style={[styles.itemText, selected && { color: colors.primary, fontWeight: '700' }]} numberOfLines={1}>
        {w.name}
      </Text>
      <StatusBadge status={status} />
    </Pressable>
  );
}

function StatusDot({ status }: { status: 'empty' | 'incomplete' | 'complete' }) {
  const bg = status === 'complete' ? colors.ok : status === 'incomplete' ? colors.warn : colors.border;
  return <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: bg }} />;
}

function QuickRoom({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <View style={{ gap: space.xs }}>
      <TextField placeholder="Yeni oda adı (ör. Salon)" value={name} onChangeText={setName} />
      <Button
        small
        variant="secondary"
        title="+ Oda ekle"
        disabled={!name.trim()}
        onPress={() => {
          onAdd(name);
          setName('');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: 'row', backgroundColor: colors.bg },
  sidebar: { width: 300, flexGrow: 0, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.surface },
  main: { padding: space.lg, gap: space.lg, paddingBottom: 80 },
  roomName: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.md,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  itemText: { fontSize: 15, color: colors.text, flex: 1 },
  phoneBar: { flexGrow: 0, flexShrink: 0, minHeight: 58, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  phoneBarInner: { padding: space.sm, gap: space.sm, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, color: colors.text, maxWidth: 220 },
});
