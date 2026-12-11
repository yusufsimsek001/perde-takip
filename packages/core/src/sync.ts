/**
 * Cihaz ↔ sunucu eşitleme: satır dönüşümleri ve birleştirme kuralları.
 * Sağlayıcıdan bağımsızdır; yalnızca düz PostgreSQL satırlarını bilir.
 */
import type {
  Address,
  Customer,
  Id,
  Room,
  WindowMeasurement,
  GlassPanel,
  Layer,
  Rod,
  Bracket,
} from './model';
import { SUPPLIER_ORDER_STATUSES, type SupplierOrder, type SupplierOrderStatus } from './supplier';
import {
  PAYMENT_METHODS,
  PAYMENT_PLANS,
  type OrderLine,
  type Payment,
  type PaymentMethod,
  type PaymentPlan,
  type SalesOrder,
} from './sales';

export const SYNC_TABLES = [
  'customer',
  'address',
  'room',
  'window_measurement',
  'supplier_order',
  'sales_order',
  'payment',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export type Row = Record<string, unknown>;

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const optStr = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const optVersion = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);

// ---------------------------------------------------------------------------
// Model → satır (gönderim). base_version: cihazın bildiği sunucu sürümü.
// ---------------------------------------------------------------------------

export function customerToRow(c: Customer): Row {
  return {
    id: c.id,
    base_version: c.version ?? null,
    branch_id: c.branchId ?? null,
    name: c.name,
    phones: c.phones,
    email: c.email ?? null,
    note: c.note ?? null,
    kvkk_consent: c.kvkkConsent ?? null,
    deleted_at: c.deletedAt ?? null,
  };
}

export function addressToRow(a: Address): Row {
  return {
    id: a.id,
    base_version: a.version ?? null,
    customer_id: a.customerId,
    label: a.label,
    text: a.text,
    city: a.city ?? null,
    district: a.district ?? null,
    deleted_at: a.deletedAt ?? null,
  };
}

export function roomToRow(r: Room): Row {
  return {
    id: r.id,
    base_version: r.version ?? null,
    address_id: r.addressId,
    name: r.name,
    sort_order: r.order,
    deleted_at: r.deletedAt ?? null,
  };
}

export function windowToRow(w: WindowMeasurement): Row {
  return {
    id: w.id,
    base_version: w.version ?? null,
    room_id: w.roomId,
    name: w.name,
    sort_order: w.order,
    type: w.type,
    width: w.width,
    height_left: w.heightLeft,
    height_right: w.heightRight,
    cornice_gap_left: w.corniceGapLeft,
    cornice_gap_right: w.corniceGapRight,
    wall_to_wall: w.wallToWall,
    cornice_height_left: w.corniceHeightLeft,
    cornice_height_right: w.corniceHeightRight,
    door_side: w.doorSide,
    door_note: w.doorNote,
    panels: w.panels,
    rod: w.rod,
    bracket: w.bracket,
    layers: w.layers,
    note: w.note,
    measured_by: w.measuredBy,
    measured_at: w.measuredAt,
    deleted_at: w.deletedAt ?? null,
    // Fotoğraflar şimdilik yalnızca cihazda; dosya yükleme sonraki adımda.
  };
}

export function supplierOrderToRow(o: SupplierOrder): Row {
  return {
    id: o.id,
    base_version: o.version ?? null,
    customer_id: o.customerId,
    supplier: o.supplier,
    items: o.items,
    status: o.status,
    ordered_at: o.orderedAt,
    expected_at: o.expectedAt,
    arrived_at: o.arrivedAt,
    cargo_company: o.cargoCompany,
    tracking_no: o.trackingNo,
    note: o.note,
    deleted_at: o.deletedAt ?? null,
  };
}

export function salesOrderToRow(o: SalesOrder): Row {
  return {
    id: o.id,
    base_version: o.version ?? null,
    customer_id: o.customerId,
    title: o.title,
    order_date: o.orderDate,
    lines: o.lines,
    discount: o.discount,
    payment_plan: o.paymentPlan,
    due_date: o.dueDate,
    installments: o.installments,
    note: o.note,
    deleted_at: o.deletedAt ?? null,
  };
}

export function paymentToRow(p: Payment): Row {
  return {
    id: p.id,
    base_version: p.version ?? null,
    sales_order_id: p.salesOrderId,
    customer_id: p.customerId,
    amount: p.amount,
    method: p.method,
    paid_at: p.paidAt,
    is_deposit: p.isDeposit,
    note: p.note,
    deleted_at: p.deletedAt ?? null,
  };
}

// ---------------------------------------------------------------------------
// Satır → model (alım)
// ---------------------------------------------------------------------------

export function rowToCustomer(r: Row): Customer {
  return {
    id: str(r.id),
    branchId: optStr(r.branch_id),
    name: str(r.name),
    phones: Array.isArray(r.phones) ? (r.phones as string[]) : [],
    email: optStr(r.email),
    note: optStr(r.note),
    kvkkConsent: (r.kvkk_consent as Customer['kvkkConsent']) ?? null,
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

export function rowToAddress(r: Row): Address {
  return {
    id: str(r.id),
    customerId: str(r.customer_id),
    label: str(r.label, 'Ev'),
    text: str(r.text),
    city: optStr(r.city),
    district: optStr(r.district),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

export function rowToRoom(r: Row): Room {
  return {
    id: str(r.id),
    addressId: str(r.address_id),
    name: str(r.name),
    order: Number(r.sort_order ?? 0),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

export function rowToWindow(r: Row): WindowMeasurement {
  const rod = (r.rod ?? {}) as Partial<Rod>;
  const bracket = (r.bracket ?? {}) as Partial<Bracket>;
  return {
    id: str(r.id),
    roomId: str(r.room_id),
    name: str(r.name),
    order: Number(r.sort_order ?? 0),
    type: (r.type as WindowMeasurement['type']) ?? 'normal',
    width: num(r.width),
    heightLeft: num(r.height_left),
    heightRight: num(r.height_right),
    corniceGapLeft: num(r.cornice_gap_left),
    corniceGapRight: num(r.cornice_gap_right),
    wallToWall: num(r.wall_to_wall),
    corniceHeightLeft: num(r.cornice_height_left),
    corniceHeightRight: num(r.cornice_height_right),
    doorSide: (r.door_side as WindowMeasurement['doorSide']) ?? null,
    doorNote: str(r.door_note),
    panels: Array.isArray(r.panels) ? (r.panels as GlassPanel[]) : [],
    rod: {
      situation: rod.situation ?? null,
      kind: rod.kind ?? null,
      unsuitable: rod.unsuitable ?? false,
      note: rod.note ?? '',
    },
    bracket: { needed: bracket.needed ?? null, type: bracket.type ?? '', quantity: bracket.quantity ?? null },
    layers: Array.isArray(r.layers) ? (r.layers as Layer[]) : [],
    note: str(r.note),
    photos: [],
    measuredBy: str(r.measured_by),
    measuredAt: (r.measured_at as string | null) ?? null,
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

export function rowToSupplierOrder(r: Row): SupplierOrder {
  const status = SUPPLIER_ORDER_STATUSES.includes(r.status as SupplierOrderStatus)
    ? (r.status as SupplierOrderStatus)
    : 'ordered';
  const day = (v: unknown) => (typeof v === 'string' && v !== '' ? v.slice(0, 10) : null);
  return {
    id: str(r.id),
    customerId: str(r.customer_id),
    supplier: str(r.supplier),
    items: str(r.items),
    status,
    orderedAt: day(r.ordered_at),
    expectedAt: day(r.expected_at),
    arrivedAt: day(r.arrived_at),
    cargoCompany: str(r.cargo_company),
    trackingNo: str(r.tracking_no),
    note: str(r.note),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

const dayOf = (v: unknown) => (typeof v === 'string' && v !== '' ? v.slice(0, 10) : null);

export function rowToSalesOrder(r: Row): SalesOrder {
  const plan = PAYMENT_PLANS.includes(r.payment_plan as PaymentPlan) ? (r.payment_plan as PaymentPlan) : null;
  return {
    id: str(r.id),
    customerId: str(r.customer_id),
    title: str(r.title),
    orderDate: dayOf(r.order_date),
    lines: Array.isArray(r.lines) ? (r.lines as OrderLine[]) : [],
    discount: num(r.discount),
    paymentPlan: plan,
    dueDate: dayOf(r.due_date),
    installments: num(r.installments),
    note: str(r.note),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

export function rowToPayment(r: Row): Payment {
  const method = PAYMENT_METHODS.includes(r.method as PaymentMethod) ? (r.method as PaymentMethod) : 'cash';
  return {
    id: str(r.id),
    salesOrderId: str(r.sales_order_id),
    customerId: str(r.customer_id),
    amount: Number(r.amount ?? 0),
    method,
    paidAt: dayOf(r.paid_at),
    isDeposit: r.is_deposit === true,
    note: str(r.note),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: (r.deleted_at as string | null) ?? null,
    version: optVersion(r.version),
  };
}

// ---------------------------------------------------------------------------
// Birleştirme
// ---------------------------------------------------------------------------

/**
 * Sunucudan gelen kayıtları yerel kayıtlarla birleştirir.
 * Cihazda gönderilmemiş değişikliği olan kayda dokunulmaz: o kayıt gönderilince
 * sunucu sürümü karşılaştırır, farklıysa çakışma olarak saklar (sessizce ezilmez).
 */
export function mergePulled<T extends { id: Id }>(
  local: Record<Id, T>,
  pulled: T[],
  dirty: ReadonlySet<Id>,
  keepLocal?: (local: T, server: T) => T,
): Record<Id, T> {
  let changed = false;
  const out: Record<Id, T> = { ...local };
  for (const server of pulled) {
    if (dirty.has(server.id)) continue;
    const prev = out[server.id];
    out[server.id] = prev && keepLocal ? keepLocal(prev, server) : server;
    changed = true;
  }
  return changed ? out : local;
}

/** Pencere birleştirirken yalnızca cihazda tutulan fotoğrafları koru. */
export function keepLocalWindowFields(local: WindowMeasurement, server: WindowMeasurement): WindowMeasurement {
  return { ...server, photos: local.photos };
}

/** Gönderim sırası: üst kayıt önce (yabancı anahtarlar için). */
export const PUSH_ORDER: SyncTable[] = [
  'customer',
  'address',
  'room',
  'window_measurement',
  'supplier_order',
  'sales_order',
  'payment',
];
