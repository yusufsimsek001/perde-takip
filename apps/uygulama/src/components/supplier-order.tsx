import {
  SUPPLIER_ORDER_NEXT_ACTION,
  SUPPLIER_ORDER_STATUS_LABELS,
  cargoTrackingUrl,
  expectedLabel,
  isLate,
  nextSupplierStatus,
  type SupplierOrder,
  type SupplierOrderStatus,
} from '@perde/core';
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Muted } from '@/components/ui';
import { useStore } from '@/store/store';
import { colors, radius, space } from '@/theme';

const STATUS_COLORS: Record<SupplierOrderStatus, { bg: string; fg: string }> = {
  ordered: { bg: colors.surfaceMuted, fg: colors.text },
  in_production: { bg: colors.warnSoft, fg: colors.warn },
  shipped: { bg: colors.primarySoft, fg: colors.primary },
  arrived: { bg: colors.okSoft, fg: colors.ok },
};

export function SupplierStatusBadge({ status, late }: { status: SupplierOrderStatus; late?: boolean }) {
  const c = late ? { bg: colors.dangerSoft, fg: colors.danger } : STATUS_COLORS[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>
        {late ? `Gecikti · ${SUPPLIER_ORDER_STATUS_LABELS[status]}` : SUPPLIER_ORDER_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

/** Tek tedarikçi siparişi satırı: dokununca düzenleme açılır, sağdaki düğme durumu bir adım ilerletir. */
export function SupplierOrderRow({
  order,
  today,
  customerName,
  canWrite,
}: {
  order: SupplierOrder;
  today: string;
  customerName?: string;
  canWrite: boolean;
}) {
  const setStatus = useStore((s) => s.setSupplierOrderStatus);
  const late = isLate(order, today);
  const next = nextSupplierStatus(order.status);
  const nextLabel = SUPPLIER_ORDER_NEXT_ACTION[order.status];

  return (
    <Pressable
      testID={`supplier-order-${order.id}`}
      style={[styles.row, late && { borderColor: colors.danger }]}
      onPress={() => router.push(`/tedarik/${order.id}`)}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.titleRow}>
          <Text style={styles.supplier}>{order.supplier || 'Tedarikçi yazılmamış'}</Text>
          <SupplierStatusBadge status={order.status} late={late} />
        </View>
        {customerName ? <Text style={styles.customer}>{customerName}</Text> : null}
        {order.items ? <Text style={styles.items}>{order.items}</Text> : null}
        <Muted style={late ? { color: colors.danger, fontWeight: '600' } : undefined}>
          {expectedLabel(order, today)}
        </Muted>
        {order.cargoCompany || order.trackingNo ? (
          <Muted>
            Kargo: {[order.cargoCompany, order.trackingNo && `takip no ${order.trackingNo}`].filter(Boolean).join(' · ')}
          </Muted>
        ) : null}
        {order.trackingNo && order.status !== 'arrived' ? (
          <Pressable
            onPress={() => {
              const url = cargoTrackingUrl(order.trackingNo);
              if (url) void Linking.openURL(url);
            }}
            hitSlop={8}
          >
            <Text style={styles.trackLink}>Kargo nerede? ›</Text>
          </Pressable>
        ) : null}
      </View>
      {canWrite && next && nextLabel ? (
        <Button
          small
          variant={next === 'arrived' ? 'primary' : 'secondary'}
          title={`${nextLabel} ✓`}
          testID={`advance-${order.id}`}
          onPress={() => setStatus(order.id, next)}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  supplier: { fontSize: 16, fontWeight: '700', color: colors.text },
  customer: { fontSize: 14, fontWeight: '600', color: colors.primary },
  items: { fontSize: 15, color: colors.text },
  trackLink: { fontSize: 14, fontWeight: '700', color: colors.primary, paddingVertical: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
});
