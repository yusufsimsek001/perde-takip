/**
 * Tedarikçi siparişi: mağazanın başka bir firmaya (tedarikçiye) verdiği sipariş.
 * Her sipariş bir müşteriye bağlıdır; böylece gelen malın kimin olduğu hep bellidir.
 * Tarihler gün olarak tutulur: "YYYY-AA-GG".
 */
import type { Id, IsoDate, SyncMeta } from './model';

export type SupplierOrderStatus = 'ordered' | 'in_production' | 'shipped' | 'arrived';

export const SUPPLIER_ORDER_STATUSES: SupplierOrderStatus[] = ['ordered', 'in_production', 'shipped', 'arrived'];

export const SUPPLIER_ORDER_STATUS_LABELS: Record<SupplierOrderStatus, string> = {
  ordered: 'Sipariş verildi',
  in_production: 'Üretimde',
  shipped: 'Yolda',
  arrived: 'Geldi',
};

/** "Yolda yap" gibi tek dokunuşla ilerletme düğmesinin yazısı. */
export const SUPPLIER_ORDER_NEXT_ACTION: Record<SupplierOrderStatus, string | null> = {
  ordered: 'Üretimde',
  in_production: 'Kargoya verildi',
  shipped: 'Geldi',
  arrived: null,
};

/** "YYYY-AA-GG" */
export type DayString = string;

export interface SupplierOrder extends SyncMeta {
  id: Id;
  customerId: Id;
  /** Siparişin verildiği firma. */
  supplier: string;
  /** Ne sipariş edildi (kumaş kodu, metre, adet...). Serbest metin. */
  items: string;
  status: SupplierOrderStatus;
  orderedAt: DayString | null;
  expectedAt: DayString | null;
  arrivedAt: DayString | null;
  cargoCompany: string;
  trackingNo: string;
  note: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  deletedAt?: IsoDate | null;
}

export function nextSupplierStatus(s: SupplierOrderStatus): SupplierOrderStatus | null {
  const i = SUPPLIER_ORDER_STATUSES.indexOf(s);
  return i >= 0 && i < SUPPLIER_ORDER_STATUSES.length - 1 ? SUPPLIER_ORDER_STATUSES[i + 1]! : null;
}

// ---------------------------------------------------------------------------
// Gün yardımcıları (saat dilimi: cihazın yerel saati)
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

export function toDay(d: Date): DayString {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(day: DayString, n: number): DayString {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return toDay(new Date(y, m - 1, d + n));
}

/** Gün sayısı farkı: b - a */
export function daysBetween(a: DayString, b: DayString): number {
  const [ay, am, ad] = a.split('-').map(Number) as [number, number, number];
  const [by, bm, bd] = b.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** "2026-12-11" → "11.12.2026"; null → "" */
export function formatDay(day: DayString | null | undefined): string {
  if (!day) return '';
  const [y, m, d] = day.split('-');
  return `${d}.${m}.${y}`;
}

export type DayParse = { ok: true; value: DayString | null } | { ok: false; error: string };

/**
 * "11.12.2026", "11/12/2026", "11.12.26", "11.12" (bu yıl) kabul edilir. Boş metin null döner.
 */
export function parseDay(input: string, today: DayString): DayParse {
  const text = input.trim();
  if (text === '') return { ok: true, value: null };
  const m = /^(\d{1,2})[./\-\s](\d{1,2})(?:[./\-\s](\d{2}|\d{4}))?$/.exec(text);
  if (!m) return { ok: false, error: 'Tarihi gün.ay.yıl yazın (ör. 18.12.2026)' };
  const d = Number(m[1]);
  const mo = Number(m[2]);
  let y = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
  if (y < 100) y += 2000;
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) {
    return { ok: false, error: 'Böyle bir tarih yok' };
  }
  return { ok: true, value: toDay(date) };
}

/**
 * Takip numarasıyla kargonun nerede olduğunu gösteren sayfa. 17TRACK kargo firmasını numaradan
 * kendisi tanır (Yurtiçi, Aras, MNG, PTT, Sürat...); firmaların kendi sayfaları doğrudan bağlantıya izin vermiyor.
 */
export function cargoTrackingUrl(trackingNo: string): string | null {
  const no = trackingNo.trim();
  return no ? `https://t.17track.net/tr#nums=${encodeURIComponent(no)}` : null;
}

// ---------------------------------------------------------------------------
// Durum özetleri
// ---------------------------------------------------------------------------

export function isOpen(o: Pick<SupplierOrder, 'status'>): boolean {
  return o.status !== 'arrived';
}

/** Tahmini geliş tarihi geçmiş ama mal gelmemiş. */
export function isLate(o: Pick<SupplierOrder, 'status' | 'expectedAt'>, today: DayString): boolean {
  return isOpen(o) && !!o.expectedAt && o.expectedAt < today;
}

/** Önümüzdeki 7 gün içinde (bugün dahil) gelmesi beklenen. */
export function isDueThisWeek(o: Pick<SupplierOrder, 'status' | 'expectedAt'>, today: DayString): boolean {
  if (!isOpen(o) || !o.expectedAt) return false;
  const diff = daysBetween(today, o.expectedAt);
  return diff >= 0 && diff <= 7;
}

/** Listede kısa açıklama: "3 gün gecikti", "Bugün gelecek", "2 gün sonra". */
export function expectedLabel(o: Pick<SupplierOrder, 'status' | 'expectedAt' | 'arrivedAt'>, today: DayString): string {
  if (o.status === 'arrived') return o.arrivedAt ? `Geldi: ${formatDay(o.arrivedAt)}` : 'Geldi';
  if (!o.expectedAt) return 'Geliş tarihi yok';
  const diff = daysBetween(today, o.expectedAt);
  if (diff < 0) return `${-diff} gün gecikti (${formatDay(o.expectedAt)})`;
  if (diff === 0) return 'Bugün gelmesi bekleniyor';
  if (diff === 1) return 'Yarın gelmesi bekleniyor';
  return `${diff} gün sonra (${formatDay(o.expectedAt)})`;
}

/** Sıra: gecikenler, sonra en yakın tarih, tarihi olmayanlar, en son gelenler. */
export function compareSupplierOrders(a: SupplierOrder, b: SupplierOrder): number {
  const rank = (o: SupplierOrder) => (o.status === 'arrived' ? 2 : o.expectedAt ? 0 : 1);
  const r = rank(a) - rank(b);
  if (r !== 0) return r;
  if (a.status === 'arrived') return (b.arrivedAt ?? b.updatedAt).localeCompare(a.arrivedAt ?? a.updatedAt);
  if (a.expectedAt && b.expectedAt && a.expectedAt !== b.expectedAt) return a.expectedAt.localeCompare(b.expectedAt);
  return b.createdAt.localeCompare(a.createdAt);
}
