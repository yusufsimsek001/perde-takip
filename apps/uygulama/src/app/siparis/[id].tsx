import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_PLANS,
  PAYMENT_PLAN_LABELS,
  PRICING_METHODS,
  PRICING_METHOD_LABELS,
  PRICING_UNITS,
  QUICK_PRODUCTS,
  formatDay,
  formatNumber,
  formatTL,
  isQuantityComputed,
  lineQuantity,
  lineTotal,
  orderBalance,
  orderSubtotal,
  parseDay,
  parseDecimal,
  toDay,
  type OrderLine,
  type PaymentMethod,
  type SalesOrder,
} from '@perde/core';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { DayField } from '@/components/day-field';
import { NumberField } from '@/components/number-field';
import { Button, Card, Choice, Muted, Notice, SectionTitle, TextField, Toggle } from '@/components/ui';
import { usePermissions } from '@/store/session';
import { paymentsOf, useStore } from '@/store/store';
import { colors, radius, space } from '@/theme';

/** Müşteri siparişi: kalemler ve fiyat hesabı, ödeme şekli, alınan ödemeler ve kalan. */
export default function SalesOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useStore((s) => s.salesOrders[id]);
  const customer = useStore((s) => (order ? s.customers[order.customerId] : undefined));
  const payments = useStore(useShallow((s) => paymentsOf(s, id)));
  const update = useStore((s) => s.updateSalesOrder);
  const remove = useStore((s) => s.removeSalesOrder);
  const perms = usePermissions();
  const canWrite = perms.canWriteMeasurements;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState(order?.title ?? '');
  const [date, setDate] = useState(formatDay(order?.orderDate));

  if (!order || order.deletedAt) {
    return (
      <View style={styles.inner}>
        <Muted>Sipariş bulunamadı.</Muted>
      </View>
    );
  }
  const today = toDay(new Date());
  const balance = orderBalance(order, payments);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: `${customer?.name ?? 'Müşteri'} · ${order.title || 'Sipariş'}` }} />

      <Card>
        <View style={styles.wrap}>
          <View style={{ flexGrow: 1, flexBasis: 200 }}>
            <TextField
              label="Sipariş adı"
              placeholder="Ör. Salon + yatak odası"
              value={title}
              editable={canWrite}
              onChangeText={(t) => {
                setTitle(t);
                update(id, { title: t });
              }}
              testID="order-title"
            />
          </View>
        </View>
        <DayField
          label="Sipariş tarihi"
          value={date}
          today={today}
          onChange={(t) => {
            setDate(t);
            const r = parseDay(t, today);
            if (r.ok) update(id, { orderDate: r.value });
          }}
        />
      </Card>

      <LinesCard order={order} canWrite={canWrite} />

      <Card>
        <SectionTitle>Hesap</SectionTitle>
        <Row label="Ara toplam" value={formatTL(orderSubtotal(order))} />
        <NumberField
          label="İndirim (TL)"
          value={order.discount}
          editable={canWrite}
          onCommit={(v) => update(id, { discount: v })}
          testID="discount"
        />
        <Row label="Toplam (KDV dahil)" value={formatTL(balance.total)} strong />
        <Row
          label={balance.deposit > 0 ? `Ödenen (${formatTL(balance.deposit)} kapora dahil)` : 'Ödenen'}
          value={formatTL(balance.paid)}
        />
        <Row
          label={balance.remaining > 0 ? 'Kalan' : balance.remaining < 0 ? 'Fazla ödeme' : 'Kalan'}
          value={formatTL(Math.abs(balance.remaining))}
          strong
          color={balance.remaining > 0 ? colors.danger : colors.ok}
          testID="remaining"
        />
      </Card>

      <PaymentCard order={order} remaining={balance.remaining} canWritePlan={canWrite} canWritePayments={perms.canWritePayments} />

      {canWrite ? (
        confirmDelete ? (
          <Card>
            <Text style={{ color: colors.text }}>Bu sipariş ve ödemeleri silinsin mi?</Text>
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

function Row({
  label,
  value,
  strong,
  color,
  testID,
}: {
  label: string;
  value: string;
  strong?: boolean;
  color?: string;
  testID?: string;
}) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, strong && { fontWeight: '700', color: colors.text }]}>{label}</Text>
      <Text testID={testID} style={[styles.sumValue, strong && { fontSize: 18, fontWeight: '800' }, color ? { color } : null]}>
        {value}
      </Text>
    </View>
  );
}

function LinesCard({ order, canWrite }: { order: SalesOrder; canWrite: boolean }) {
  const addLine = useStore((s) => s.addOrderLine);
  const pleats = useStore((s) => s.settings.measurement.defaultPleatRatios);
  return (
    <Card>
      <SectionTitle>Kalemler</SectionTitle>
      {order.lines.length === 0 ? <Muted>Henüz kalem yok. Aşağıdan ürün seçerek ekleyin.</Muted> : null}
      {order.lines.map((l, i) => (
        <LineEditor key={l.id} orderId={order.id} line={l} index={i} canWrite={canWrite} />
      ))}
      {canWrite ? (
        <View style={{ gap: space.sm }}>
          <Muted>Kalem ekle:</Muted>
          <View style={styles.wrap}>
            {QUICK_PRODUCTS.map((p) => (
              <Button
                key={p.label}
                small
                variant="secondary"
                title={`+ ${p.label}`}
                testID={`add-line-${p.label}`}
                onPress={() =>
                  addLine(order.id, {
                    description: p.label,
                    method: p.method,
                    pleat: p.pleatKey ? (pleats[p.pleatKey] ?? null) : null,
                  })
                }
              />
            ))}
            <Button small variant="secondary" title="+ Diğer" onPress={() => addLine(order.id)} />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function LineEditor({ orderId, line, index, canWrite }: { orderId: string; line: OrderLine; index: number; canWrite: boolean }) {
  const updateLine = useStore((s) => s.updateOrderLine);
  const removeLine = useStore((s) => s.removeOrderLine);
  const [description, setDescription] = useState(line.description);
  const set = (patch: Partial<OrderLine>) => updateLine(orderId, line.id, patch);
  const unit = PRICING_UNITS[line.method];
  const computed = isQuantityComputed(line);
  const qty = lineQuantity(line);

  return (
    <View style={styles.line} testID={`line-${index}`}>
      <View style={styles.lineHeader}>
        <View style={{ flex: 1 }}>
          <TextField
            placeholder="Ürün (ör. Salon tül, kartela 4021)"
            value={description}
            editable={canWrite}
            onChangeText={(t) => {
              setDescription(t);
              set({ description: t });
            }}
          />
        </View>
        {canWrite ? <Button small variant="ghost" title="Sil" onPress={() => removeLine(orderId, line.id)} /> : null}
      </View>
      {canWrite ? (
        <Choice
          options={PRICING_METHODS.map((m) => ({ value: m, label: PRICING_METHOD_LABELS[m] }))}
          value={line.method}
          onChange={(m) => set({ method: m })}
        />
      ) : (
        <Muted>{PRICING_METHOD_LABELS[line.method]}</Muted>
      )}
      <View style={styles.wrap}>
        {line.method === 'meter_pleat' ? (
          <>
            <NumberField label="En (m)" grow value={line.width} editable={canWrite} onCommit={(v) => set({ width: v })} testID={`width-${index}`} />
            <NumberField label="Pile" grow value={line.pleat} editable={canWrite} onCommit={(v) => set({ pleat: v })} />
          </>
        ) : null}
        {line.method === 'm2' ? (
          <>
            <NumberField label="En (m)" grow value={line.width} editable={canWrite} onCommit={(v) => set({ width: v })} testID={`width-${index}`} />
            <NumberField label="Boy (m)" grow value={line.height} editable={canWrite} onCommit={(v) => set({ height: v })} />
          </>
        ) : null}
        {computed ? (
          <View style={{ flexGrow: 1, flexBasis: 120, gap: 4 }}>
            <Text style={styles.fieldLabel}>Miktar</Text>
            <Text style={styles.computed}>
              {formatNumber(qty)} {unit}
            </Text>
          </View>
        ) : (
          <NumberField
            label={`Miktar (${unit})`} grow
            value={line.quantity}
            editable={canWrite}
            onCommit={(v) => set({ quantity: v })}
            testID={`qty-${index}`}
          />
        )}
        <NumberField
          label={`Birim fiyat (TL / ${unit})`} grow
          value={line.unitPrice}
          editable={canWrite}
          onCommit={(v) => set({ unitPrice: v })}
          testID={`price-${index}`}
        />
      </View>
      <View style={styles.sumRow}>
        <Muted>
          {qty && line.unitPrice ? `${formatNumber(qty)} ${unit} × ${formatTL(line.unitPrice)}` : 'Miktar ve birim fiyatı girin'}
        </Muted>
        <Text style={styles.lineTotal}>{formatTL(lineTotal(line))}</Text>
      </View>
    </View>
  );
}

function PaymentCard({
  order,
  remaining,
  canWritePlan,
  canWritePayments,
}: {
  order: SalesOrder;
  remaining: number;
  canWritePlan: boolean;
  canWritePayments: boolean;
}) {
  const update = useStore((s) => s.updateSalesOrder);
  const payments = useStore(useShallow((s) => paymentsOf(s, order.id)));
  const addPayment = useStore((s) => s.addPayment);
  const removePayment = useStore((s) => s.removePayment);
  const today = toDay(new Date());
  const [due, setDue] = useState(formatDay(order.dueDate));

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(order.paymentPlan === 'card' ? 'card' : 'cash');
  const [paidAt, setPaidAt] = useState(formatDay(today));
  const [isDeposit, setIsDeposit] = useState(payments.length === 0);
  const parsedAmount = parseDecimal(amount);
  const parsedDate = parseDay(paidAt, today);
  const canAdd = parsedAmount.ok && parsedAmount.value !== null && parsedDate.ok;

  return (
    <Card>
      <SectionTitle>Ödeme</SectionTitle>
      <Text style={styles.fieldLabel}>Ödeme şekli</Text>
      {canWritePlan ? (
        <Choice
          options={PAYMENT_PLANS.map((p) => ({ value: p, label: PAYMENT_PLAN_LABELS[p] }))}
          value={order.paymentPlan}
          onChange={(p) => update(order.id, { paymentPlan: p })}
          testIDPrefix="plan"
        />
      ) : (
        <Text style={styles.computed}>{order.paymentPlan ? PAYMENT_PLAN_LABELS[order.paymentPlan] : 'Seçilmedi'}</Text>
      )}
      {order.paymentPlan === 'installment' || order.paymentPlan === 'card' ? (
        <View style={styles.wrap}>
          <NumberField
            label="Taksit sayısı"
            value={order.installments}
            editable={canWritePlan}
            onCommit={(v) => update(order.id, { installments: v === null ? null : Math.round(v) })}
          />
        </View>
      ) : null}
      {order.paymentPlan === 'installment' ? (
        <DayField
          label="Vade (son ödeme günü)"
          value={due}
          today={today}
          quick={[
            { label: '+1 ay', days: 30 },
            { label: '+2 ay', days: 60 },
            { label: '+3 ay', days: 90 },
          ]}
          onChange={(t) => {
            setDue(t);
            const r = parseDay(t, today);
            if (r.ok) update(order.id, { dueDate: r.value });
          }}
        />
      ) : null}
      {order.paymentPlan === 'installment' && order.dueDate && order.dueDate < today && remaining > 0 ? (
        <Notice tone="danger">Vade geçti, {formatTL(remaining)} tahsil edilmedi.</Notice>
      ) : null}

      <Text style={[styles.fieldLabel, { marginTop: space.sm }]}>Alınan ödemeler</Text>
      {payments.length === 0 ? <Muted>Henüz ödeme alınmadı.</Muted> : null}
      {payments.map((p) => (
        <View key={p.id} style={styles.paymentRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.paymentAmount}>
              {formatTL(p.amount)}
              {p.isDeposit ? <Text style={styles.depositTag}>  KAPORA</Text> : null}
            </Text>
            <Muted>
              {formatDay(p.paidAt)} · {PAYMENT_METHOD_LABELS[p.method]}
              {p.note ? ` · ${p.note}` : ''}
            </Muted>
          </View>
          {canWritePayments ? <Button small variant="ghost" title="Sil" onPress={() => removePayment(p.id)} /> : null}
        </View>
      ))}

      {canWritePayments ? (
        <View style={styles.newPayment}>
          <Text style={styles.fieldLabel}>Ödeme ekle</Text>
          <View style={[styles.wrap, { alignItems: 'flex-end' }]}>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <TextField
                label="Tutar (TL)"
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="Ör. 2.000"
                testID="payment-amount"
              />
            </View>
            {remaining > 0 ? (
              <Button
                small
                variant="secondary"
                title={`Kalanın tamamı (${formatTL(remaining)})`}
                onPress={() => {
                  setAmount(formatNumber(remaining));
                  setIsDeposit(false);
                }}
              />
            ) : null}
          </View>
          {!parsedAmount.ok ? <Text style={{ color: colors.danger, fontSize: 13 }}>{parsedAmount.error}</Text> : null}
          <Choice
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
            value={method}
            onChange={setMethod}
            testIDPrefix="method"
          />
          <DayField label="Ödeme tarihi" value={paidAt} onChange={setPaidAt} today={today} />
          <Toggle label="Kapora (önden alınan para)" value={isDeposit} onChange={setIsDeposit} testID="is-deposit" />
          <Button
            title="Ödemeyi ekle"
            disabled={!canAdd}
            testID="add-payment"
            onPress={() => {
              if (!parsedAmount.ok || parsedAmount.value === null || !parsedDate.ok) return;
              addPayment(order.id, { amount: parsedAmount.value, method, paidAt: parsedDate.value ?? today, isDeposit });
              setAmount('');
              setIsDeposit(false);
            }}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  line: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
    backgroundColor: colors.bg,
  },
  lineHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  lineTotal: { fontSize: 17, fontWeight: '800', color: colors.text },
  fieldLabel: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
  computed: { fontSize: 18, fontWeight: '700', color: colors.text, paddingVertical: 10 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  sumLabel: { fontSize: 15, color: colors.textMuted },
  sumValue: { fontSize: 16, fontWeight: '600', color: colors.text },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    backgroundColor: colors.surface,
  },
  paymentAmount: { fontSize: 16, fontWeight: '700', color: colors.text },
  depositTag: { fontSize: 12, fontWeight: '800', color: colors.primary },
  newPayment: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md },
});
