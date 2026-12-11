import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_SETTINGS,
  compareSupplierOrders,
  createLayer,
  createPanel,
  createWindow,
  keepLocalWindowFields,
  mergePulled,
  rowToAddress,
  rowToCustomer,
  rowToRoom,
  createOrderLine,
  rowToPayment,
  rowToSalesOrder,
  rowToSupplierOrder,
  rowToWindow,
  toDay,
  type Address,
  type Customer,
  type GlassPanel,
  type Id,
  type Layer,
  type LayerKind,
  type MeasurementSettings,
  type Room,
  type Row,
  type OrderLine,
  type Payment,
  type PricingMethod,
  type SalesOrder,
  type SupplierOrder,
  type SupplierOrderStatus,
  type SyncTable,
  type WindowMeasurement,
  type WindowType,
} from '@perde/core';
import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Yerel veri deposu.
 * Her değişiklik cihazda anında saklanır (internet gerekmez) ve "gönderilecek" olarak işaretlenir.
 * Sunucu ayarlıysa eşitleme motoru (sync/engine.ts) bu işaretli kayıtları gönderir, değişenleri alır.
 */

export const KVKK_TEXT_VERSION = '2026-12-v1';

export interface AppSettings {
  /** Ölçüyü alan kişi. Sunucu modunda girişteki ad soyaddan gelir. */
  userName: string;
  measurement: MeasurementSettings;
}

interface Data {
  customers: Record<Id, Customer>;
  addresses: Record<Id, Address>;
  rooms: Record<Id, Room>;
  windows: Record<Id, WindowMeasurement>;
  supplierOrders: Record<Id, SupplierOrder>;
  salesOrders: Record<Id, SalesOrder>;
  payments: Record<Id, Payment>;
  settings: AppSettings;
  /** Sunucuya gönderilmemiş kayıtlar. */
  dirty: Record<SyncTable, Record<Id, true>>;
  /** Tablo başına en son alınan değişikliğin sunucu zamanı. */
  syncCursor: Partial<Record<SyncTable, string>>;
}

const EMPTY_DIRTY: Record<SyncTable, Record<Id, true>> = {
  customer: {},
  address: {},
  room: {},
  window_measurement: {},
  supplier_order: {},
  sales_order: {},
  payment: {},
};

function mark(d: Data['dirty'], table: SyncTable, id: Id): Data['dirty'] {
  return { ...d, [table]: { ...d[table], [id]: true } };
}

/** Ölçü sayılan alanlar: bunlardan biri değişince "ölçüyü alan / tarih" güncellenir. */
const MEASUREMENT_KEYS: (keyof WindowMeasurement)[] = [
  'type',
  'width',
  'heightLeft',
  'heightRight',
  'corniceHeightLeft',
  'corniceHeightRight',
  'corniceGapLeft',
  'corniceGapRight',
  'wallToWall',
  'doorSide',
  'panels',
  'rod',
  'bracket',
  'layers',
];

interface Actions {
  addCustomer(input: {
    branchId?: Id;
    name: string;
    phones: string[];
    note?: string;
    kvkkConsent: boolean;
    address?: { label: string; text: string; city?: string; district?: string };
  }): Id;
  updateCustomer(id: Id, patch: Partial<Omit<Customer, 'id'>>): void;
  addAddress(customerId: Id, input: { label: string; text: string; city?: string; district?: string }): Id;
  addRoom(addressId: Id, name: string): Id;
  renameRoom(id: Id, name: string): void;
  removeRoom(id: Id): void;
  addWindow(roomId: Id, type?: WindowType): Id;
  updateWindow(id: Id, patch: Partial<WindowMeasurement>): void;
  removeWindow(id: Id): void;
  addPanel(windowId: Id): Id;
  updatePanel(windowId: Id, panelId: Id, patch: Partial<GlassPanel>): void;
  removePanel(windowId: Id, panelId: Id): void;
  addLayer(windowId: Id, kind: LayerKind): Id;
  updateLayer(windowId: Id, layerId: Id, patch: Partial<Layer>): void;
  removeLayer(windowId: Id, layerId: Id): void;
  addSupplierOrder(
    customerId: Id,
    input: Partial<Omit<SupplierOrder, 'id' | 'customerId' | 'createdAt' | 'updatedAt'>>,
  ): Id;
  updateSupplierOrder(id: Id, patch: Partial<Omit<SupplierOrder, 'id' | 'customerId'>>): void;
  /** Durumu değiştirir; "Geldi" olunca geliş tarihi bugün olarak yazılır (boşsa). */
  setSupplierOrderStatus(id: Id, status: SupplierOrderStatus): void;
  removeSupplierOrder(id: Id): void;
  addSalesOrder(customerId: Id): Id;
  updateSalesOrder(id: Id, patch: Partial<Omit<SalesOrder, 'id' | 'customerId'>>): void;
  removeSalesOrder(id: Id): void;
  addOrderLine(orderId: Id, input?: { description?: string; method?: PricingMethod; pleat?: number | null }): Id;
  updateOrderLine(orderId: Id, lineId: Id, patch: Partial<OrderLine>): void;
  removeOrderLine(orderId: Id, lineId: Id): void;
  addPayment(salesOrderId: Id, input: Pick<Payment, 'amount' | 'method' | 'paidAt' | 'isDeposit'> & { note?: string }): Id;
  removePayment(id: Id): void;
  updateSettings(patch: Partial<AppSettings>): void;
  loadSample(): Id;

  /** Sunucudan gelen satırları birleştirir. */
  applyPulled(table: SyncTable, rows: Row[]): void;
  /** Gönderilen kayıtların işaretini kaldırır (gönderim sırasında yeniden değişmediyse). */
  markPushed(table: SyncTable, ids: Id[], snapshot: Record<Id, string | undefined>): void;
  setCursor(table: SyncTable, cursor: string): void;
  /** Çıkışta cihazdaki firma verisini siler. */
  resetData(): void;
}

export function pendingCount(s: Pick<Data, 'dirty'>): number {
  return Object.values(s.dirty).reduce((n, t) => n + Object.keys(t).length, 0);
}

/** Tablo adından yerel kayıt haritasına. */
export function recordsOf(s: Data, table: SyncTable): Record<Id, { id: Id; updatedAt?: string }> {
  switch (table) {
    case 'customer':
      return s.customers;
    case 'address':
      return s.addresses;
    case 'room':
      return s.rooms;
    case 'window_measurement':
      return s.windows;
    case 'supplier_order':
      return s.supplierOrders;
    case 'sales_order':
      return s.salesOrders;
    case 'payment':
      return s.payments;
  }
}

export type Store = Data & Actions;

const now = () => new Date().toISOString();

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const patchWindow = (id: Id, fn: (w: WindowMeasurement) => Partial<WindowMeasurement>) => {
        set((s) => {
          const w = s.windows[id];
          if (!w) return s;
          const patch = fn(w);
          const t = now();
          const touchesMeasurement = Object.keys(patch).some((k) =>
            MEASUREMENT_KEYS.includes(k as keyof WindowMeasurement),
          );
          const next: WindowMeasurement = { ...w, ...patch, updatedAt: t };
          if (touchesMeasurement) {
            next.measuredAt = t;
            next.measuredBy = s.settings.userName || w.measuredBy;
          }
          return { windows: { ...s.windows, [id]: next }, dirty: mark(s.dirty, 'window_measurement', id) };
        });
      };

      return {
        customers: {},
        addresses: {},
        rooms: {},
        windows: {},
        supplierOrders: {},
        salesOrders: {},
        payments: {},
        settings: { userName: '', measurement: DEFAULT_SETTINGS },
        dirty: EMPTY_DIRTY,
        syncCursor: {},

        addCustomer(input) {
          const id = randomUUID();
          const t = now();
          const customer: Customer = {
            id,
            branchId: input.branchId,
            name: input.name.trim(),
            phones: input.phones.map((p) => p.trim()).filter(Boolean),
            note: input.note?.trim() || undefined,
            kvkkConsent: input.kvkkConsent
              ? { at: t, textVersion: KVKK_TEXT_VERSION, by: get().settings.userName }
              : null,
            createdAt: t,
            updatedAt: t,
          };
          set((s) => ({ customers: { ...s.customers, [id]: customer }, dirty: mark(s.dirty, 'customer', id) }));
          if (input.address && input.address.text.trim()) {
            get().addAddress(id, input.address);
          }
          return id;
        },

        updateCustomer(id, patch) {
          set((s) => {
            const c = s.customers[id];
            if (!c) return s;
            return {
              customers: { ...s.customers, [id]: { ...c, ...patch, updatedAt: now() } },
              dirty: mark(s.dirty, 'customer', id),
            };
          });
        },

        addAddress(customerId, input) {
          const id = randomUUID();
          const address: Address = {
            id,
            customerId,
            label: input.label.trim() || 'Ev',
            text: input.text.trim(),
            city: input.city?.trim() || undefined,
            district: input.district?.trim() || undefined,
            createdAt: now(),
            updatedAt: now(),
          };
          set((s) => ({ addresses: { ...s.addresses, [id]: address }, dirty: mark(s.dirty, 'address', id) }));
          return id;
        },

        addRoom(addressId, name) {
          const id = randomUUID();
          const order = Object.values(get().rooms).filter((r) => r.addressId === addressId).length;
          const t = now();
          const room: Room = { id, addressId, name: name.trim() || `Oda ${order + 1}`, order, createdAt: t, updatedAt: t };
          set((s) => ({ rooms: { ...s.rooms, [id]: room }, dirty: mark(s.dirty, 'room', id) }));
          return id;
        },

        renameRoom(id, name) {
          set((s) => {
            const r = s.rooms[id];
            if (!r) return s;
            return { rooms: { ...s.rooms, [id]: { ...r, name, updatedAt: now() } }, dirty: mark(s.dirty, 'room', id) };
          });
        },

        removeRoom(id) {
          set((s) => {
            const r = s.rooms[id];
            if (!r) return s;
            return {
              rooms: { ...s.rooms, [id]: { ...r, deletedAt: now(), updatedAt: now() } },
              dirty: mark(s.dirty, 'room', id),
            };
          });
        },

        addWindow(roomId, type = 'normal') {
          const id = randomUUID();
          const siblings = Object.values(get().windows).filter((w) => w.roomId === roomId && !w.deletedAt);
          const label = type === 'glass_balcony' ? 'Cam balkon' : type === 'balcony_door' ? 'Balkon kapısı' : 'Pencere';
          const w = createWindow({
            id,
            roomId,
            name: `${label} ${siblings.length + 1}`,
            order: siblings.length,
            type,
            now: now(),
          });
          w.measuredBy = get().settings.userName;
          set((s) => ({ windows: { ...s.windows, [id]: w }, dirty: mark(s.dirty, 'window_measurement', id) }));
          return id;
        },

        updateWindow(id, patch) {
          patchWindow(id, () => patch);
        },

        removeWindow(id) {
          set((s) => {
            const w = s.windows[id];
            if (!w) return s;
            return {
              windows: { ...s.windows, [id]: { ...w, deletedAt: now(), updatedAt: now() } },
              dirty: mark(s.dirty, 'window_measurement', id),
            };
          });
        },

        addPanel(windowId) {
          const id = randomUUID();
          patchWindow(windowId, (w) => ({ panels: [...w.panels, createPanel(id, w.panels.at(-1))] }));
          return id;
        },

        updatePanel(windowId, panelId, patch) {
          patchWindow(windowId, (w) => ({
            panels: w.panels.map((p) => (p.id === panelId ? { ...p, ...patch } : p)),
          }));
        },

        removePanel(windowId, panelId) {
          patchWindow(windowId, (w) => ({ panels: w.panels.filter((p) => p.id !== panelId) }));
        },

        addLayer(windowId, kind) {
          const id = randomUUID();
          const settings = get().settings.measurement;
          patchWindow(windowId, (w) => ({ layers: [...w.layers, createLayer(id, kind, settings)] }));
          return id;
        },

        updateLayer(windowId, layerId, patch) {
          patchWindow(windowId, (w) => ({
            layers: w.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
          }));
        },

        removeLayer(windowId, layerId) {
          patchWindow(windowId, (w) => ({ layers: w.layers.filter((l) => l.id !== layerId) }));
        },

        addSupplierOrder(customerId, input) {
          const id = randomUUID();
          const t = now();
          const order: SupplierOrder = {
            id,
            customerId,
            supplier: (input.supplier ?? '').trim(),
            items: (input.items ?? '').trim(),
            status: input.status ?? 'ordered',
            orderedAt: input.orderedAt === undefined ? toDay(new Date()) : input.orderedAt,
            expectedAt: input.expectedAt ?? null,
            arrivedAt: input.arrivedAt ?? null,
            cargoCompany: (input.cargoCompany ?? '').trim(),
            trackingNo: (input.trackingNo ?? '').trim(),
            note: (input.note ?? '').trim(),
            createdAt: t,
            updatedAt: t,
          };
          if (order.status === 'arrived' && !order.arrivedAt) order.arrivedAt = toDay(new Date());
          set((s) => ({
            supplierOrders: { ...s.supplierOrders, [id]: order },
            dirty: mark(s.dirty, 'supplier_order', id),
          }));
          return id;
        },

        updateSupplierOrder(id, patch) {
          set((s) => {
            const o = s.supplierOrders[id];
            if (!o) return s;
            return {
              supplierOrders: { ...s.supplierOrders, [id]: { ...o, ...patch, updatedAt: now() } },
              dirty: mark(s.dirty, 'supplier_order', id),
            };
          });
        },

        setSupplierOrderStatus(id, status) {
          const o = get().supplierOrders[id];
          if (!o) return;
          get().updateSupplierOrder(id, {
            status,
            arrivedAt: status === 'arrived' ? (o.arrivedAt ?? toDay(new Date())) : null,
          });
        },

        addSalesOrder(customerId) {
          const id = randomUUID();
          const t = now();
          const count = Object.values(get().salesOrders).filter((o) => o.customerId === customerId && !o.deletedAt).length;
          const order: SalesOrder = {
            id,
            customerId,
            title: `Sipariş ${count + 1}`,
            orderDate: toDay(new Date()),
            lines: [],
            discount: null,
            paymentPlan: null,
            dueDate: null,
            installments: null,
            note: '',
            createdAt: t,
            updatedAt: t,
          };
          set((s) => ({ salesOrders: { ...s.salesOrders, [id]: order }, dirty: mark(s.dirty, 'sales_order', id) }));
          return id;
        },

        updateSalesOrder(id, patch) {
          set((s) => {
            const o = s.salesOrders[id];
            if (!o) return s;
            return {
              salesOrders: { ...s.salesOrders, [id]: { ...o, ...patch, updatedAt: now() } },
              dirty: mark(s.dirty, 'sales_order', id),
            };
          });
        },

        removeSalesOrder(id) {
          get().updateSalesOrder(id, { deletedAt: now() });
          for (const p of Object.values(get().payments)) {
            if (p.salesOrderId === id && !p.deletedAt) get().removePayment(p.id);
          }
        },

        addOrderLine(orderId, input) {
          const id = randomUUID();
          const o = get().salesOrders[orderId];
          if (!o) return id;
          const line = createOrderLine(id, input?.method ?? 'piece', input?.description ?? '', input?.pleat ?? null);
          get().updateSalesOrder(orderId, { lines: [...o.lines, line] });
          return id;
        },

        updateOrderLine(orderId, lineId, patch) {
          const o = get().salesOrders[orderId];
          if (!o) return;
          get().updateSalesOrder(orderId, { lines: o.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)) });
        },

        removeOrderLine(orderId, lineId) {
          const o = get().salesOrders[orderId];
          if (!o) return;
          get().updateSalesOrder(orderId, { lines: o.lines.filter((l) => l.id !== lineId) });
        },

        addPayment(salesOrderId, input) {
          const id = randomUUID();
          const order = get().salesOrders[salesOrderId];
          if (!order) return id;
          const t = now();
          const payment: Payment = {
            id,
            salesOrderId,
            customerId: order.customerId,
            amount: input.amount,
            method: input.method,
            paidAt: input.paidAt,
            isDeposit: input.isDeposit,
            note: input.note?.trim() ?? '',
            createdAt: t,
            updatedAt: t,
          };
          set((s) => ({ payments: { ...s.payments, [id]: payment }, dirty: mark(s.dirty, 'payment', id) }));
          return id;
        },

        removePayment(id) {
          set((s) => {
            const p = s.payments[id];
            if (!p) return s;
            return {
              payments: { ...s.payments, [id]: { ...p, deletedAt: now(), updatedAt: now() } },
              dirty: mark(s.dirty, 'payment', id),
            };
          });
        },

        removeSupplierOrder(id) {
          get().updateSupplierOrder(id, { deletedAt: now() });
        },

        updateSettings(patch) {
          set((s) => ({ settings: { ...s.settings, ...patch } }));
        },

        applyPulled(table, rows) {
          set((s) => {
            const dirty = new Set(Object.keys(s.dirty[table]));
            switch (table) {
              case 'customer':
                return { customers: mergePulled(s.customers, rows.map(rowToCustomer), dirty) };
              case 'address':
                return { addresses: mergePulled(s.addresses, rows.map(rowToAddress), dirty) };
              case 'room':
                return { rooms: mergePulled(s.rooms, rows.map(rowToRoom), dirty) };
              case 'window_measurement':
                return {
                  windows: mergePulled(s.windows, rows.map(rowToWindow), dirty, keepLocalWindowFields),
                };
              case 'supplier_order':
                return { supplierOrders: mergePulled(s.supplierOrders, rows.map(rowToSupplierOrder), dirty) };
              case 'sales_order':
                return { salesOrders: mergePulled(s.salesOrders, rows.map(rowToSalesOrder), dirty) };
              case 'payment':
                return { payments: mergePulled(s.payments, rows.map(rowToPayment), dirty) };
            }
          });
        },

        markPushed(table, ids, snapshot) {
          set((s) => {
            const records = recordsOf(s, table);
            const next = { ...s.dirty[table] };
            for (const id of ids) {
              if (records[id]?.updatedAt === snapshot[id]) delete next[id];
            }
            return { dirty: { ...s.dirty, [table]: next } };
          });
        },

        setCursor(table, cursor) {
          set((s) => ({ syncCursor: { ...s.syncCursor, [table]: cursor } }));
        },

        resetData() {
          set((s) => ({
            customers: {},
            addresses: {},
            rooms: {},
            windows: {},
            supplierOrders: {},
            salesOrders: {},
            payments: {},
            dirty: EMPTY_DIRTY,
            syncCursor: {},
            settings: { ...s.settings, userName: '' },
          }));
        },

        loadSample() {
          const a = get();
          const customerId = a.addCustomer({
            name: 'Ayşe Yılmaz (örnek)',
            phones: ['0532 000 00 00'],
            note: 'Salon için tül + fon düşünüyor.',
            kvkkConsent: true,
            address: { label: 'Ev', text: 'Atatürk Cad. No: 12 D: 5', city: 'Trabzon', district: 'Ortahisar' },
          });
          const addressId = Object.values(get().addresses).find((x) => x.customerId === customerId)!.id;
          const salon = a.addRoom(addressId, 'Salon');
          const w1 = a.addWindow(salon, 'normal');
          a.updateWindow(w1, {
            width: 320,
            heightLeft: 262.5,
            heightRight: 265,
            corniceHeightLeft: 12,
            corniceHeightRight: 12,
            corniceGapLeft: 20,
            corniceGapRight: 18.5,
            wallToWall: 410,
            rod: { situation: 'none_we_install', kind: 'double', unsuitable: false, note: '' },
            note: 'Sağ taraf duvar yamuk.',
          });
          a.addLayer(w1, 'tul');
          a.addLayer(w1, 'fon');
          const w2 = a.addWindow(salon, 'balcony_door');
          a.updateWindow(w2, { width: 90, heightLeft: 262 });
          const balkon = a.addRoom(addressId, 'Balkon');
          const w3 = a.addWindow(balkon, 'glass_balcony');
          for (let i = 0; i < 4; i++) a.addPanel(w3);
          const panels = get().windows[w3]!.panels;
          panels.forEach((p, i) => a.updatePanel(w3, p.id, { width: 78, height: 165, isOpening: i === 1 }));
          const day = (n: number) => {
            const d = new Date();
            d.setDate(d.getDate() + n);
            return toDay(d);
          };
          a.addSupplierOrder(customerId, {
            supplier: 'Örnek Tekstil',
            items: 'Tül kartela 4021 beyaz, 9,6 m',
            status: 'shipped',
            orderedAt: day(-5),
            expectedAt: day(1),
            cargoCompany: 'Yurtiçi Kargo',
            trackingNo: '1234567890',
          });
          a.addSupplierOrder(customerId, {
            supplier: 'Örnek Korniş',
            items: 'İkili korniş 330 cm',
            status: 'in_production',
            orderedAt: day(-10),
            expectedAt: day(-2),
          });
          const so = a.addSalesOrder(customerId);
          a.updateSalesOrder(so, { title: 'Salon', paymentPlan: 'installment', dueDate: day(30), installments: 3 });
          const tul = a.addOrderLine(so, { description: 'Salon tül, kartela 4021', method: 'meter_pleat', pleat: 3 });
          a.updateOrderLine(so, tul, { width: 3.2, unitPrice: 250 });
          const fon = a.addOrderLine(so, { description: 'Salon fon', method: 'meter_pleat', pleat: 2.5 });
          a.updateOrderLine(so, fon, { width: 3.2, unitPrice: 300 });
          const rod = a.addOrderLine(so, { description: 'İkili korniş', method: 'meter' });
          a.updateOrderLine(so, rod, { quantity: 3.3, unitPrice: 200 });
          const stor = a.addOrderLine(so, { description: 'Balkon kapısı stor', method: 'm2' });
          a.updateOrderLine(so, stor, { width: 0.9, height: 2.2, unitPrice: 550 });
          a.addPayment(so, { amount: 2000, method: 'cash', paidAt: day(0), isDeposit: true });
          return customerId;
        },
      };
    },
    {
      name: 'perde-defteri-v1',
      storage: createJSONStorage(() => AsyncStorage),
      version: 5,
      // v1 → v2: eşitleme alanları eklendi; mevcut yerel kayıtlar "gönderilecek" sayılır.
      migrate: (persisted, version) => {
        const s = persisted as Data;
        if (version < 2) {
          s.dirty = {
            customer: Object.fromEntries(Object.keys(s.customers ?? {}).map((id) => [id, true])),
            address: Object.fromEntries(Object.keys(s.addresses ?? {}).map((id) => [id, true])),
            room: Object.fromEntries(Object.keys(s.rooms ?? {}).map((id) => [id, true])),
            window_measurement: Object.fromEntries(Object.keys(s.windows ?? {}).map((id) => [id, true])),
          } as Data['dirty'];
          s.syncCursor = {};
        }
        // v2 → v3: H – duvardan duvara alanı eklendi; eski pencerelerde boş başlar.
        if (version < 3) {
          for (const w of Object.values(s.windows ?? {})) {
            if (w.wallToWall === undefined) w.wallToWall = null;
          }
        }
        // v3 → v4: tedarikçi siparişleri eklendi.
        if (version < 4) {
          s.supplierOrders = s.supplierOrders ?? {};
          s.dirty = { ...EMPTY_DIRTY, ...s.dirty, supplier_order: s.dirty?.supplier_order ?? {} };
        }
        // v4 → v5: müşteri siparişleri ve ödemeler eklendi.
        if (version < 5) {
          s.salesOrders = s.salesOrders ?? {};
          s.payments = s.payments ?? {};
          s.dirty = { ...EMPTY_DIRTY, ...s.dirty };
        }
        return s as Store;
      },
    },
  ),
);

// ---------------------------------------------------------------------------
// Seçiciler
// ---------------------------------------------------------------------------

export function addressesOf(s: Pick<Data, 'addresses'>, customerId: Id): Address[] {
  return Object.values(s.addresses)
    .filter((a) => a.customerId === customerId && !a.deletedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function roomsOf(s: Pick<Data, 'rooms'>, addressId: Id): Room[] {
  return Object.values(s.rooms)
    .filter((r) => r.addressId === addressId && !r.deletedAt)
    .sort((a, b) => a.order - b.order);
}

export function windowsOf(s: Pick<Data, 'windows'>, roomId: Id): WindowMeasurement[] {
  return Object.values(s.windows)
    .filter((w) => w.roomId === roomId && !w.deletedAt)
    .sort((a, b) => a.order - b.order);
}

export function supplierOrdersOf(s: Pick<Data, 'supplierOrders'>, customerId: Id): SupplierOrder[] {
  return Object.values(s.supplierOrders)
    .filter((o) => o.customerId === customerId && !o.deletedAt)
    .sort(compareSupplierOrders);
}

export function salesOrdersOf(s: Pick<Data, 'salesOrders'>, customerId: Id): SalesOrder[] {
  return Object.values(s.salesOrders)
    .filter((o) => o.customerId === customerId && !o.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function paymentsOf(s: Pick<Data, 'payments'>, salesOrderId: Id): Payment[] {
  return Object.values(s.payments)
    .filter((p) => p.salesOrderId === salesOrderId && !p.deletedAt)
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
}

/** Türkçe karakterlere duyarsız arama için normalleştirme. */
export function normalize(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

export function searchCustomers(s: Pick<Data, 'customers'>, query: string): Customer[] {
  const all = Object.values(s.customers)
    .filter((c) => !c.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const q = normalize(query.trim());
  if (!q) return all;
  const digits = q.replace(/\D/g, '');
  return all.filter(
    (c) =>
      normalize(c.name).includes(q) ||
      (digits.length >= 3 && c.phones.some((p) => p.replace(/\D/g, '').includes(digits))),
  );
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useStore.persist.onFinishHydration(onChange),
    () => useStore.persist.hasHydrated(),
    () => false,
  );
}
