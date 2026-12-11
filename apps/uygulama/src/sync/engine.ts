import {
  PUSH_ORDER,
  SYNC_TABLES,
  addressToRow,
  customerToRow,
  roomToRow,
  paymentToRow,
  salesOrderToRow,
  supplierOrderToRow,
  windowToRow,
  type Row,
  type SyncTable,
} from '@perde/core';
import { create } from 'zustand';

import { backend } from '@/server';
import { useNotifications } from '@/store/notifications';
import { useSession } from '@/store/session';
import { recordsOf, useStore } from '@/store/store';

/**
 * Eşitleme motoru:
 *  1. Cihazda "gönderilecek" işaretli kayıtları üstten alta (müşteri → adres → oda → pencere) gönderir.
 *  2. Her tablo için son eşitlemeden bu yana sunucuda değişenleri alır.
 * Sunucu, eski sürüm üzerinden yapılmış değişikliği ezmez; çakışma olarak saklar.
 */

const PULL_PAGE = 500;
/** Aynı anda yapılan işlemleri kaçırmamak için imleç bu kadar geriden başlar. */
const CURSOR_OVERLAP_MS = 5_000;

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error';

interface SyncState {
  phase: SyncPhase;
  lastSyncAt: string | null;
  error: string | null;
  /** Bu cihazdan gönderilip çakışmaya düşen kayıt sayısı (son eşitlemede). */
  lastConflicts: number;
}

export const useSyncStatus = create<SyncState>()(() => ({
  phase: 'idle',
  lastSyncAt: null,
  error: null,
  lastConflicts: 0,
}));

function toRow(table: SyncTable, record: unknown): Row {
  switch (table) {
    case 'customer': {
      const row = customerToRow(record as never);
      // Yerel modda açılmış müşterinin şubesi yoktur: kullanıcının ilk şubesine bağlanır.
      if (!row.branch_id) {
        const m = useSession.getState().membership;
        row.branch_id = m?.branchIds[0] ?? useSession.getState().branches[0]?.id ?? null;
      }
      return row;
    }
    case 'address':
      return addressToRow(record as never);
    case 'room':
      return roomToRow(record as never);
    case 'window_measurement':
      return windowToRow(record as never);
    case 'supplier_order':
      return supplierOrderToRow(record as never);
    case 'sales_order':
      return salesOrderToRow(record as never);
    case 'payment':
      return paymentToRow(record as never);
  }
}

let running: Promise<void> | null = null;

/** Bir eşitleme turu. Zaten çalışıyorsa onu bekler. */
export function syncNow(): Promise<void> {
  if (!backend) return Promise.resolve();
  if (!running) {
    running = runOnce().finally(() => {
      running = null;
    });
  }
  return running;
}

async function runOnce(): Promise<void> {
  const server = backend!;
  useSyncStatus.setState({ phase: 'syncing' });
  try {
    let conflicts = 0;

    for (const table of PUSH_ORDER) {
      const state = useStore.getState();
      const ids = Object.keys(state.dirty[table]);
      if (ids.length === 0) continue;
      const records = recordsOf(state, table);
      const snapshot: Record<string, string | undefined> = {};
      const rows: Row[] = [];
      for (const id of ids) {
        const rec = records[id];
        if (!rec) continue;
        snapshot[id] = rec.updatedAt;
        rows.push(toRow(table, rec));
      }
      const res = await server.push(table, rows);
      conflicts += res.conflicts.length;
      // Çakışan kayıt da işaretten çıkar: sunucu iki tarafı da sakladı, cihaz sunucudakini alacak.
      useStore.getState().markPushed(table, [...res.applied, ...res.conflicts], snapshot);
    }

    for (const table of SYNC_TABLES) {
      let since = useStore.getState().syncCursor[table] ?? null;
      for (let page = 0; page < 50; page++) {
        const rows = await server.pull(table, since, PULL_PAGE);
        if (rows.length === 0) break;
        useStore.getState().applyPulled(table, rows);
        const last = String(rows[rows.length - 1]!.updated_at);
        const next = new Date(new Date(last).getTime() - CURSOR_OVERLAP_MS).toISOString();
        useStore.getState().setCursor(table, next);
        if (rows.length < PULL_PAGE) break;
        since = last;
      }
    }

    void useNotifications.getState().refresh();

    useSyncStatus.setState({
      phase: 'idle',
      lastSyncAt: new Date().toISOString(),
      error: null,
      lastConflicts: conflicts,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const offline = /ulaşılamadı|network|fetch/i.test(message);
    useSyncStatus.setState({ phase: offline ? 'offline' : 'error', error: message });
  }
}
