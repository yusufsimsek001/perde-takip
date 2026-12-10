import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_SETTINGS,
  createLayer,
  createPanel,
  createWindow,
  type Address,
  type Customer,
  type GlassPanel,
  type Id,
  type Layer,
  type LayerKind,
  type MeasurementSettings,
  type Room,
  type WindowMeasurement,
  type WindowType,
} from '@perde/core';
import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Yerel veri deposu.
 * Her değişiklik cihazda anında saklanır (internet gerekmez).
 * Sunucu senkronizasyonu (Supabase + PowerSync) sonraki adımda bu katmanın arkasına eklenecek.
 */

export const KVKK_TEXT_VERSION = '2026-12-v1';

export interface AppSettings {
  /** Ölçüyü alan kişi (giriş sistemi gelene kadar cihazda tutulur). */
  userName: string;
  measurement: MeasurementSettings;
}

interface Data {
  customers: Record<Id, Customer>;
  addresses: Record<Id, Address>;
  rooms: Record<Id, Room>;
  windows: Record<Id, WindowMeasurement>;
  settings: AppSettings;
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
  'doorSide',
  'panels',
  'rod',
  'bracket',
  'layers',
];

interface Actions {
  addCustomer(input: {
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
  updateSettings(patch: Partial<AppSettings>): void;
  loadSample(): Id;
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
          return { windows: { ...s.windows, [id]: next } };
        });
      };

      return {
        customers: {},
        addresses: {},
        rooms: {},
        windows: {},
        settings: { userName: '', measurement: DEFAULT_SETTINGS },

        addCustomer(input) {
          const id = randomUUID();
          const t = now();
          const customer: Customer = {
            id,
            name: input.name.trim(),
            phones: input.phones.map((p) => p.trim()).filter(Boolean),
            note: input.note?.trim() || undefined,
            kvkkConsent: input.kvkkConsent
              ? { at: t, textVersion: KVKK_TEXT_VERSION, by: get().settings.userName }
              : null,
            createdAt: t,
            updatedAt: t,
          };
          set((s) => ({ customers: { ...s.customers, [id]: customer } }));
          if (input.address && input.address.text.trim()) {
            get().addAddress(id, input.address);
          }
          return id;
        },

        updateCustomer(id, patch) {
          set((s) => {
            const c = s.customers[id];
            if (!c) return s;
            return { customers: { ...s.customers, [id]: { ...c, ...patch, updatedAt: now() } } };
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
          };
          set((s) => ({ addresses: { ...s.addresses, [id]: address } }));
          return id;
        },

        addRoom(addressId, name) {
          const id = randomUUID();
          const order = Object.values(get().rooms).filter((r) => r.addressId === addressId).length;
          const room: Room = { id, addressId, name: name.trim() || `Oda ${order + 1}`, order, createdAt: now() };
          set((s) => ({ rooms: { ...s.rooms, [id]: room } }));
          return id;
        },

        renameRoom(id, name) {
          set((s) => {
            const r = s.rooms[id];
            if (!r) return s;
            return { rooms: { ...s.rooms, [id]: { ...r, name } } };
          });
        },

        removeRoom(id) {
          set((s) => {
            const r = s.rooms[id];
            if (!r) return s;
            return { rooms: { ...s.rooms, [id]: { ...r, deletedAt: now() } } };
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
          set((s) => ({ windows: { ...s.windows, [id]: w } }));
          return id;
        },

        updateWindow(id, patch) {
          patchWindow(id, () => patch);
        },

        removeWindow(id) {
          set((s) => {
            const w = s.windows[id];
            if (!w) return s;
            return { windows: { ...s.windows, [id]: { ...w, deletedAt: now() } } };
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

        updateSettings(patch) {
          set((s) => ({ settings: { ...s.settings, ...patch } }));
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
          return customerId;
        },
      };
    },
    {
      name: 'perde-defteri-v1',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);

// ---------------------------------------------------------------------------
// Seçiciler
// ---------------------------------------------------------------------------

export function addressesOf(s: Pick<Data, 'addresses'>, customerId: Id): Address[] {
  return Object.values(s.addresses)
    .filter((a) => a.customerId === customerId)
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
  const all = Object.values(s.customers).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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
