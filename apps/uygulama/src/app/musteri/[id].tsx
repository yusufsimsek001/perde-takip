import { WINDOW_TYPE_LABELS, checkWindow, formatCmLabel, toDay, type Address } from '@perde/core';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { SupplierOrderRow } from '@/components/supplier-order';
import { Button, Card, Muted, SectionTitle, StatusBadge, TextField } from '@/components/ui';
import { usePermissions } from '@/store/session';
import { addressesOf, roomsOf, supplierOrdersOf, useStore, windowsOf } from '@/store/store';
import { colors, radius, space } from '@/theme';

const ROOM_SUGGESTIONS = ['Salon', 'Yatak odası', 'Çocuk odası', 'Mutfak', 'Balkon', 'Çalışma odası'];

export default function CustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const customer = useStore((s) => s.customers[id]);
  const addresses = useStore(useShallow((s) => addressesOf(s, id)));
  const addAddress = useStore((s) => s.addAddress);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [text, setText] = useState('');
  const canWrite = usePermissions().canWriteMeasurements;

  if (!customer) {
    return (
      <View style={styles.inner}>
        <Muted>Müşteri bulunamadı.</Muted>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner}>
      <Stack.Screen options={{ title: customer.name }} />
      <Card>
        <Text style={styles.name}>{customer.name}</Text>
        <View style={styles.wrap}>
          {customer.phones.map((p) => (
            <Pressable key={p} onPress={() => Linking.openURL(`tel:${p.replace(/\s/g, '')}`)}>
              <Text style={styles.phone}>📞 {p}</Text>
            </Pressable>
          ))}
        </View>
        {customer.note ? <Muted>{customer.note}</Muted> : null}
        <Muted>KVKK onayı: {customer.kvkkConsent ? 'Var' : 'Yok'}</Muted>
      </Card>

      {addresses.map((a) => (
        <AddressBlock key={a.id} address={a} />
      ))}

      {!canWrite ? null : adding ? (
        <Card>
          <SectionTitle>Yeni adres</SectionTitle>
          <TextField label="Etiket" placeholder="Ev, yazlık, iş yeri" value={label} onChangeText={setLabel} />
          <TextField label="Açık adres" value={text} onChangeText={setText} multiline />
          <View style={styles.wrap}>
            <Button
              title="Adresi ekle"
              disabled={!text.trim()}
              onPress={() => {
                addAddress(customer.id, { label, text });
                setAdding(false);
                setLabel('');
                setText('');
              }}
            />
            <Button title="Vazgeç" variant="ghost" onPress={() => setAdding(false)} />
          </View>
        </Card>
      ) : (
        <Button title="+ Adres ekle" variant="secondary" onPress={() => setAdding(true)} testID="add-address" />
      )}

      <SupplierOrdersBlock customerId={customer.id} />
    </ScrollView>
  );
}

function SupplierOrdersBlock({ customerId }: { customerId: string }) {
  const orders = useStore(useShallow((s) => supplierOrdersOf(s, customerId)));
  const canWrite = usePermissions().canWriteMeasurements;
  const today = toDay(new Date());
  return (
    <Card>
      <SectionTitle
        right={
          canWrite ? (
            <Button
              small
              title="+ Tedarikçi siparişi"
              testID="add-supplier-order"
              onPress={() => router.push(`/tedarik/yeni?musteri=${customerId}`)}
            />
          ) : null
        }
      >
        Tedarikçi siparişleri
      </SectionTitle>
      {orders.length === 0 ? (
        <Muted>Bu müşteri için başka firmaya verilmiş sipariş yok.</Muted>
      ) : (
        orders.map((o) => <SupplierOrderRow key={o.id} order={o} today={today} canWrite={canWrite} />)
      )}
    </Card>
  );
}

function AddressBlock({ address }: { address: Address }) {
  const rooms = useStore(useShallow((s) => roomsOf(s, address.id)));
  const addRoom = useStore((s) => s.addRoom);
  const [custom, setCustom] = useState('');
  const canWrite = usePermissions().canWriteMeasurements;

  return (
    <Card>
      <SectionTitle
        right={
          <Button
            small
            title="Ölçü ekranını aç"
            testID={`open-measure-${address.label}`}
            onPress={() => router.push(`/olcu/${address.id}`)}
          />
        }
      >
        {address.label}
      </SectionTitle>
      <Muted>
        {address.text}
        {address.district || address.city ? ` – ${[address.district, address.city].filter(Boolean).join(' / ')}` : ''}
      </Muted>

      {rooms.map((r) => (
        <RoomBlock key={r.id} roomId={r.id} addressId={address.id} />
      ))}

      {canWrite ? <View style={{ gap: space.sm }}>
        <Muted>Oda ekle:</Muted>
        <View style={styles.wrap}>
          {ROOM_SUGGESTIONS.map((n) => (
            <Button key={n} small variant="secondary" title={`+ ${n}`} onPress={() => addRoom(address.id, n)} />
          ))}
        </View>
        <View style={[styles.wrap, { alignItems: 'center' }]}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <TextField placeholder="Başka bir oda adı" value={custom} onChangeText={setCustom} testID="custom-room" />
          </View>
          <Button
            small
            title="Ekle"
            disabled={!custom.trim()}
            onPress={() => {
              addRoom(address.id, custom);
              setCustom('');
            }}
          />
        </View>
      </View> : null}
    </Card>
  );
}

function RoomBlock({ roomId, addressId }: { roomId: string; addressId: string }) {
  const room = useStore((s) => s.rooms[roomId]);
  const windows = useStore(useShallow((s) => windowsOf(s, roomId)));
  const settings = useStore((s) => s.settings.measurement);
  const addWindow = useStore((s) => s.addWindow);
  const canWrite = usePermissions().canWriteMeasurements;
  if (!room) return null;

  return (
    <View style={styles.room}>
      <View style={styles.roomHeader}>
        <Text style={styles.roomName}>{room.name}</Text>
        {canWrite ? <Button
          small
          variant="secondary"
          title="+ Pencere"
          onPress={() => {
            const wid = addWindow(roomId);
            router.push(`/olcu/${addressId}?pencere=${wid}`);
          }}
        /> : null}
      </View>
      {windows.length === 0 ? <Muted>Pencere yok.</Muted> : null}
      {windows.map((w) => {
        const c = checkWindow(w, settings);
        return (
          <Pressable
            key={w.id}
            style={styles.windowRow}
            onPress={() => router.push(`/olcu/${addressId}?pencere=${w.id}`)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.windowName}>{w.name}</Text>
              <Muted>
                {WINDOW_TYPE_LABELS[w.type]}
                {w.type !== 'glass_balcony' ? ` · en ${formatCmLabel(w.width)}` : ` · ${w.panels.length} panel`}
              </Muted>
            </View>
            <StatusBadge status={c.status} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.lg },
  name: { fontSize: 22, fontWeight: '700', color: colors.text },
  phone: { fontSize: 16, color: colors.primary, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  room: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
    backgroundColor: colors.bg,
  },
  roomHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roomName: { fontSize: 16, fontWeight: '700', color: colors.text },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  windowName: { fontSize: 15, fontWeight: '600', color: colors.text },
});
