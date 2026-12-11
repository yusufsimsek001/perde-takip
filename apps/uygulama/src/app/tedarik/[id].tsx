import {
  SUPPLIER_ORDER_STATUSES,
  SUPPLIER_ORDER_STATUS_LABELS,
  addDays,
  formatDay,
  parseDay,
  toDay,
  type SupplierOrderStatus,
} from '@perde/core';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Choice, Muted, Notice, SectionTitle, TextField } from '@/components/ui';
import { usePermissions } from '@/store/session';
import { useStore } from '@/store/store';
import { colors, space } from '@/theme';

const CARGO_SUGGESTIONS = ['Yurtiçi', 'Aras', 'MNG', 'Sürat', 'PTT', 'Ambar', 'Firma aracı'];

/** Tedarikçi siparişi: yeni (/tedarik/yeni?musteri=...) veya düzenleme (/tedarik/<id>). */
export default function SupplierOrderScreen() {
  const { id, musteri } = useLocalSearchParams<{ id: string; musteri?: string }>();
  const isNew = id === 'yeni';
  const existing = useStore((s) => (isNew ? undefined : s.supplierOrders[id]));
  const customerId = isNew ? musteri : existing?.customerId;
  const customer = useStore((s) => (customerId ? s.customers[customerId] : undefined));
  const allOrders = useStore((s) => s.supplierOrders);
  const add = useStore((s) => s.addSupplierOrder);
  const update = useStore((s) => s.updateSupplierOrder);
  const remove = useStore((s) => s.removeSupplierOrder);
  const canWrite = usePermissions().canWriteMeasurements;
  const today = toDay(new Date());

  const [supplier, setSupplier] = useState(existing?.supplier ?? '');
  const [items, setItems] = useState(existing?.items ?? '');
  const [status, setStatus] = useState<SupplierOrderStatus>(existing?.status ?? 'ordered');
  const [orderedAt, setOrderedAt] = useState(formatDay(existing ? existing.orderedAt : today));
  const [expectedAt, setExpectedAt] = useState(formatDay(existing?.expectedAt));
  const [arrivedAt, setArrivedAt] = useState(formatDay(existing?.arrivedAt));
  const [cargoCompany, setCargoCompany] = useState(existing?.cargoCompany ?? '');
  const [trackingNo, setTrackingNo] = useState(existing?.trackingNo ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  /** Daha önce yazılmış tedarikçi adları: tekrar yazmamak için. */
  const knownSuppliers = useMemo(() => {
    const names = new Set<string>();
    for (const o of Object.values(allOrders)) if (!o.deletedAt && o.supplier) names.add(o.supplier);
    return [...names].sort((a, b) => a.localeCompare(b, 'tr')).slice(0, 12);
  }, [allOrders]);

  const ordered = parseDay(orderedAt, today);
  const expected = parseDay(expectedAt, today);
  const arrived = parseDay(arrivedAt, today);
  const valid = supplier.trim() !== '' && ordered.ok && expected.ok && arrived.ok;

  if (!isNew && !existing) {
    return (
      <View style={styles.inner}>
        <Muted>Sipariş bulunamadı.</Muted>
      </View>
    );
  }
  if (!customerId || !customer) {
    return (
      <View style={styles.inner}>
        <Muted>Müşteri bulunamadı. Tedarikçi siparişini müşteri sayfasından ekleyin.</Muted>
      </View>
    );
  }

  const save = () => {
    if (!valid || !ordered.ok || !expected.ok || !arrived.ok) return;
    const fields = {
      supplier: supplier.trim(),
      items: items.trim(),
      status,
      orderedAt: ordered.value,
      expectedAt: expected.value,
      arrivedAt: status === 'arrived' ? (arrived.value ?? today) : null,
      cargoCompany: cargoCompany.trim(),
      trackingNo: trackingNo.trim(),
      note: note.trim(),
    };
    if (isNew) add(customerId, fields);
    else update(id, fields);
    router.back();
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Yeni tedarikçi siparişi' : 'Tedarikçi siparişi' }} />
      <Muted>
        Müşteri: <Text style={{ fontWeight: '700', color: colors.text }}>{customer.name}</Text>
      </Muted>

      <Card>
        <SectionTitle>Durum</SectionTitle>
        <Choice
          options={SUPPLIER_ORDER_STATUSES.map((s) => ({ value: s, label: SUPPLIER_ORDER_STATUS_LABELS[s] }))}
          value={status}
          onChange={(s) => {
            setStatus(s);
            if (s === 'arrived' && !arrivedAt) setArrivedAt(formatDay(today));
          }}
          testIDPrefix="status"
        />
      </Card>

      <Card>
        <SectionTitle>Sipariş</SectionTitle>
        <TextField
          label="Tedarikçi firma *"
          placeholder="Siparişi verdiğiniz firma"
          value={supplier}
          onChangeText={setSupplier}
          testID="supplier"
        />
        {knownSuppliers.length > 0 ? (
          <View style={styles.wrap}>
            {knownSuppliers.map((n) => (
              <Button key={n} small variant="secondary" title={n} onPress={() => setSupplier(n)} />
            ))}
          </View>
        ) : null}
        <TextField
          label="Ne sipariş edildi"
          placeholder="Ör. Tül kartela 4021 beyaz, 9,6 m"
          value={items}
          onChangeText={setItems}
          multiline
          testID="items"
        />
        <DayField label="Sipariş tarihi" value={orderedAt} onChange={setOrderedAt} today={today} />
        <DayField
          label="Tahmini geliş tarihi"
          value={expectedAt}
          onChange={setExpectedAt}
          today={today}
          quick={[
            { label: '+3 gün', days: 3 },
            { label: '+1 hafta', days: 7 },
            { label: '+2 hafta', days: 14 },
          ]}
          testID="expected"
        />
        {status === 'arrived' ? (
          <DayField label="Geldiği tarih" value={arrivedAt} onChange={setArrivedAt} today={today} />
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Kargo</SectionTitle>
        <TextField label="Kargo firması" value={cargoCompany} onChangeText={setCargoCompany} testID="cargo" />
        <View style={styles.wrap}>
          {CARGO_SUGGESTIONS.map((n) => (
            <Button key={n} small variant="secondary" title={n} onPress={() => setCargoCompany(n)} />
          ))}
        </View>
        <TextField label="Takip numarası" value={trackingNo} onChangeText={setTrackingNo} autoCorrect={false} />
        <TextField label="Not" value={note} onChangeText={setNote} multiline />
      </Card>

      {canWrite ? (
        <View style={styles.wrap}>
          <Button title="Kaydet" onPress={save} disabled={!valid} testID="save-supplier-order" />
          <Button title="Vazgeç" variant="ghost" onPress={() => router.back()} />
        </View>
      ) : (
        <Notice tone="info">Bu siparişi yalnızca görüntüleyebilirsiniz.</Notice>
      )}
      {!supplier.trim() && canWrite ? <Muted>Kaydetmek için tedarikçi firmayı yazın.</Muted> : null}

      {!isNew && canWrite ? (
        confirmDelete ? (
          <Card>
            <Text style={{ color: colors.text }}>Bu tedarikçi siparişi silinsin mi?</Text>
            <View style={styles.wrap}>
              <Button
                title="Evet, sil"
                variant="danger"
                onPress={() => {
                  remove(id);
                  router.back();
                }}
              />
              <Button title="Vazgeç" variant="ghost" onPress={() => setConfirmDelete(false)} />
            </View>
          </Card>
        ) : (
          <Button title="Siparişi sil" variant="danger" onPress={() => setConfirmDelete(true)} />
        )
      ) : null}
    </ScrollView>
  );
}

function DayField({
  label,
  value,
  onChange,
  today,
  quick,
  testID,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  today: string;
  quick?: { label: string; days: number }[];
  testID?: string;
}) {
  const parsed = parseDay(value, today);
  return (
    <View style={{ gap: space.xs }}>
      <TextField
        label={label}
        placeholder="gün.ay.yıl"
        value={value}
        onChangeText={onChange}
        keyboardType="numbers-and-punctuation"
        testID={testID}
      />
      {!parsed.ok ? <Text style={{ color: colors.danger, fontSize: 13 }}>{parsed.error}</Text> : null}
      <View style={styles.wrap}>
        <Button small variant="secondary" title="Bugün" onPress={() => onChange(formatDay(today))} />
        {(quick ?? []).map((q) => (
          <Button
            key={q.label}
            small
            variant="secondary"
            title={q.label}
            onPress={() => onChange(formatDay(addDays(today, q.days)))}
          />
        ))}
        {value ? <Button small variant="ghost" title="Temizle" onPress={() => onChange('')} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
