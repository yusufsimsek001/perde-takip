import {
  DIMENSIONS,
  formatCmLabel,
  rowToWindow,
  type Row,
  type WindowMeasurement,
} from '@perde/core';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Muted, Notice, SectionTitle } from '@/components/ui';
import { backend, type Conflict } from '@/server';
import { useStore } from '@/store/store';
import { syncNow } from '@/sync/engine';
import { colors, space } from '@/theme';

const TABLE_LABELS: Record<string, string> = {
  customer: 'Müşteri',
  address: 'Adres',
  room: 'Oda',
  window_measurement: 'Pencere',
  supplier_order: 'Tedarikçi siparişi',
  sales_order: 'Sipariş',
  payment: 'Ödeme',
};

/**
 * Aynı kaydı iki kişi farklı sürümler üzerinden değiştirdiğinde sunucu ikisini de saklar.
 * Sahip / satış burada hangisinin geçerli olacağına karar verir.
 */
export default function ConflictsScreen() {
  const [items, setItems] = useState<Conflict[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      setItems(await backend.listConflicts());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const keepServer = async (c: Conflict) => {
    await backend!.resolveConflict(c.id);
    await load();
  };

  const applyClient = async (c: Conflict) => {
    if (c.tableName === 'window_measurement') {
      const merged = rowToWindow({ ...c.serverRow, ...c.clientRow });
      const patch: Partial<WindowMeasurement> = {};
      for (const d of DIMENSIONS) patch[d.field] = merged[d.field];
      Object.assign(patch, {
        type: merged.type,
        doorSide: merged.doorSide,
        doorNote: merged.doorNote,
        panels: merged.panels,
        rod: merged.rod,
        bracket: merged.bracket,
        layers: merged.layers,
        note: merged.note,
      });
      useStore.getState().updateWindow(c.recordId, patch);
    }
    await backend!.resolveConflict(c.id);
    await syncNow();
    await load();
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {items.length === 0 ? <Muted>Çakışan kayıt yok.</Muted> : null}
      {items.map((c) => (
        <Card key={c.id}>
          <SectionTitle>
            {TABLE_LABELS[c.tableName] ?? c.tableName}: {String(c.serverRow.name ?? c.serverRow.supplier ?? c.serverRow.title ?? c.serverRow.amount ?? '')}
          </SectionTitle>
          <Muted>
            {new Date(c.createdAt).toLocaleString('tr-TR')} · cihazdan gelen: {String(c.clientRow.measured_by ?? '—')} ·
            sunucudaki: {String(c.serverRow.measured_by ?? '—')}
          </Muted>
          <Diff server={c.serverRow} client={c.clientRow} />
          <View style={styles.row}>
            <Button small variant="secondary" title="Sunucudakini koru" onPress={() => void keepServer(c)} />
            {c.tableName === 'window_measurement' ? (
              <Button small title="Cihazdan geleni uygula" onPress={() => void applyClient(c)} />
            ) : null}
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

function Diff({ server, client }: { server: Row; client: Row }) {
  const keys = Object.keys(client).filter(
    (k) =>
      !['id', 'base_version', 'measured_at', 'deleted_at'].includes(k) &&
      JSON.stringify(normalize(client[k])) !== JSON.stringify(normalize(server[k])),
  );
  if (keys.length === 0) return <Muted>Fark yok.</Muted>;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.diffRow}>
        <Text style={[styles.cell, styles.head]}>Alan</Text>
        <Text style={[styles.cell, styles.head]}>Sunucudaki</Text>
        <Text style={[styles.cell, styles.head]}>Cihazdan gelen</Text>
      </View>
      {keys.map((k) => (
        <View key={k} style={styles.diffRow}>
          <Text style={styles.cell}>{fieldLabel(k)}</Text>
          <Text style={styles.cell}>{show(k, server[k])}</Text>
          <Text style={[styles.cell, { color: colors.accent }]}>{show(k, client[k])}</Text>
        </View>
      ))}
    </View>
  );
}

const SNAKE_TO_FIELD: Record<string, string> = {
  width: 'width',
  height_left: 'heightLeft',
  height_right: 'heightRight',
  cornice_gap_left: 'corniceGapLeft',
  cornice_gap_right: 'corniceGapRight',
  cornice_height_left: 'corniceHeightLeft',
  cornice_height_right: 'corniceHeightRight',
  wall_to_wall: 'wallToWall',
};

function fieldLabel(k: string): string {
  const d = DIMENSIONS.find((x) => x.field === SNAKE_TO_FIELD[k]);
  if (d) return `${d.letter} – ${d.label}`;
  return (
    {
      panels: 'Paneller',
      layers: 'Katmanlar',
      rod: 'Korniş',
      bracket: 'Aparat',
      note: 'Not',
      name: 'Ad',
      type: 'Tip',
      measured_by: 'Ölçüyü alan',
      door_side: 'Kapı yönü',
      door_note: 'Kapı notu',
      sort_order: 'Sıra',
    }[k] ?? k
  );
}

function normalize(v: unknown): unknown {
  if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v)) return Number(v);
  return v ?? null;
}

function show(k: string, v: unknown): string {
  if (SNAKE_TO_FIELD[k]) return formatCmLabel(v === null || v === undefined ? null : Number(v));
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: space.lg, gap: space.lg },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  diffRow: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1, fontSize: 14, color: colors.text },
  head: { fontWeight: '700', color: colors.textMuted },
});
