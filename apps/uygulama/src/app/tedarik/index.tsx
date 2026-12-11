import { compareSupplierOrders, isDueThisWeek, isLate, isOpen, toDay, type SupplierOrder } from '@perde/core';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { SupplierOrderRow } from '@/components/supplier-order';
import { Choice, Muted, Notice, TextField } from '@/components/ui';
import { usePermissions } from '@/store/session';
import { normalize, useStore } from '@/store/store';
import { colors, space } from '@/theme';

type Filter = 'open' | 'late' | 'week' | 'arrived' | 'all';

/** Tüm müşterilerin tedarikçi siparişleri: ne nerede, ne zaman gelecek, hangisi gecikti. */
export default function SupplierOrdersScreen() {
  const { orders, customers } = useStore(useShallow((s) => ({ orders: s.supplierOrders, customers: s.customers })));
  const canWrite = usePermissions().canWriteMeasurements;
  const today = toDay(new Date());
  const [query, setQuery] = useState('');

  const all = useMemo(
    () =>
      Object.values(orders)
        .filter((o) => !o.deletedAt && customers[o.customerId] && !customers[o.customerId]!.deletedAt)
        .sort(compareSupplierOrders),
    [orders, customers],
  );
  const counts = useMemo(
    () => ({
      open: all.filter(isOpen).length,
      late: all.filter((o) => isLate(o, today)).length,
      week: all.filter((o) => isDueThisWeek(o, today)).length,
    }),
    [all, today],
  );
  const [filter, setFilter] = useState<Filter>('open');

  const shown = useMemo(() => {
    const match: Record<Filter, (o: SupplierOrder) => boolean> = {
      open: isOpen,
      late: (o) => isLate(o, today),
      week: (o) => isDueThisWeek(o, today),
      arrived: (o) => o.status === 'arrived',
      all: () => true,
    };
    const q = normalize(query.trim());
    return all.filter(match[filter]).filter((o) => {
      if (!q) return true;
      const c = customers[o.customerId];
      return [o.supplier, o.items, o.trackingNo, o.cargoCompany, c?.name ?? ''].some((t) => normalize(t).includes(q));
    });
  }, [all, filter, query, customers, today]);

  return (
    <View style={styles.page}>
      <View style={styles.inner}>
        {counts.late > 0 ? (
          <Notice tone="danger">
            {counts.late} siparişin tahmini geliş tarihi geçti. Tedarikçiyi arayıp yeni tarihi yazın.
          </Notice>
        ) : null}
        <Choice
          value={filter}
          onChange={setFilter}
          testIDPrefix="filter"
          options={[
            { value: 'open', label: `Bekleyenler (${counts.open})` },
            { value: 'late', label: `Gecikenler (${counts.late})` },
            { value: 'week', label: `Bu hafta gelecek (${counts.week})` },
            { value: 'arrived', label: 'Gelenler' },
            { value: 'all', label: 'Tümü' },
          ]}
        />
        <TextField
          placeholder="Tedarikçi, müşteri, ürün veya takip no ara"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
        <FlatList
          data={shown}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.xl }}
          ListEmptyComponent={
            <Muted>
              {all.length === 0
                ? 'Henüz tedarikçi siparişi yok. Müşteri sayfasındaki “+ Tedarikçi siparişi” ile ekleyin.'
                : 'Bu listede sipariş yok.'}
            </Muted>
          }
          renderItem={({ item }) => (
            <SupplierOrderRow
              order={item}
              today={today}
              customerName={customers[item.customerId]?.name}
              canWrite={canWrite}
            />
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  inner: { flex: 1, width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.md },
});
