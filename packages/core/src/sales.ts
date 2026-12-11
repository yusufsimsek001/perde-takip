/**
 * Müşteri siparişi (satış): kalemler, fiyat hesabı ve ödemeler.
 * Fiyatlar TL ve KDV dahildir. Miktarı satıcı elle girer; en × pile veya en × boy yazılırsa
 * miktar bunlardan hesaplanır.
 */
import type { Id, IsoDate, SyncMeta } from './model';
import type { DayString } from './supplier';

export type PricingMethod = 'meter_pleat' | 'm2' | 'meter' | 'piece';

export const PRICING_METHODS: PricingMethod[] = ['meter_pleat', 'm2', 'meter', 'piece'];

export const PRICING_METHOD_LABELS: Record<PricingMethod, string> = {
  meter_pleat: 'Metre × pile',
  m2: 'Metrekare',
  meter: 'Metre',
  piece: 'Adet',
};

export const PRICING_UNITS: Record<PricingMethod, string> = {
  meter_pleat: 'm',
  m2: 'm²',
  meter: 'm',
  piece: 'adet',
};

export interface OrderLine {
  id: Id;
  /** Ürün: "Salon tül, kartela 4021" gibi. */
  description: string;
  method: PricingMethod;
  /** En (metre). Metre × pile ve metrekarede miktarı hesaplamak için. */
  width: number | null;
  /** Boy (metre). Yalnızca metrekarede. */
  height: number | null;
  /** Pile oranı. Yalnızca metre × pilede. */
  pleat: number | null;
  /** Elle girilen miktar (m, m² veya adet). En/boy/pile doluysa onlardan hesaplanan kullanılır. */
  quantity: number | null;
  /** Birim fiyat (TL, KDV dahil). */
  unitPrice: number | null;
}

export type PaymentPlan = 'cash' | 'card' | 'installment';

export const PAYMENT_PLANS: PaymentPlan[] = ['cash', 'card', 'installment'];

export const PAYMENT_PLAN_LABELS: Record<PaymentPlan, string> = {
  cash: 'Peşin',
  card: 'Kredi kartı',
  installment: 'Vadeli',
};

export interface SalesOrder extends SyncMeta {
  id: Id;
  customerId: Id;
  /** Kısa ad: "Salon + yatak odası" gibi. */
  title: string;
  orderDate: DayString | null;
  lines: OrderLine[];
  /** İndirim (TL). */
  discount: number | null;
  paymentPlan: PaymentPlan | null;
  /** Vadeli satışta son ödeme günü. */
  dueDate: DayString | null;
  /** Kartla veya vadeli taksit sayısı. */
  installments: number | null;
  note: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  deletedAt?: IsoDate | null;
}

export type PaymentMethod = 'cash' | 'card' | 'transfer';

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'card', 'transfer'];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Nakit',
  card: 'Kart',
  transfer: 'Havale / EFT',
};

export interface Payment extends SyncMeta {
  id: Id;
  salesOrderId: Id;
  customerId: Id;
  amount: number;
  method: PaymentMethod;
  paidAt: DayString | null;
  /** Önden alınan para (kapora). */
  isDeposit: boolean;
  note: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  deletedAt?: IsoDate | null;
}

// ---------------------------------------------------------------------------
// Hesap
// ---------------------------------------------------------------------------

const round2 = (n: number) => Math.round(n * 100) / 100;

export function createOrderLine(id: Id, method: PricingMethod = 'piece', description = '', pleat: number | null = null): OrderLine {
  return { id, description, method, width: null, height: null, pleat, quantity: null, unitPrice: null };
}

/** Kalemin miktarı: en/boy/pile doluysa onlardan, değilse elle girilenden. */
export function lineQuantity(l: OrderLine): number | null {
  if (l.method === 'meter_pleat' && l.width && l.pleat) return round2(l.width * l.pleat);
  if (l.method === 'm2' && l.width && l.height) return round2(l.width * l.height);
  return l.quantity;
}

/** Miktar en/boy/pileden mi hesaplanıyor? (O zaman miktar alanı elle değiştirilemez.) */
export function isQuantityComputed(l: OrderLine): boolean {
  return (l.method === 'meter_pleat' && !!l.width && !!l.pleat) || (l.method === 'm2' && !!l.width && !!l.height);
}

export function lineTotal(l: OrderLine): number {
  const q = lineQuantity(l);
  if (!q || !l.unitPrice) return 0;
  return round2(q * l.unitPrice);
}

export function orderSubtotal(o: Pick<SalesOrder, 'lines'>): number {
  return round2(o.lines.reduce((s, l) => s + lineTotal(l), 0));
}

export function orderTotal(o: Pick<SalesOrder, 'lines' | 'discount'>): number {
  return Math.max(0, round2(orderSubtotal(o) - (o.discount ?? 0)));
}

export function paidTotal(payments: Pick<Payment, 'amount' | 'deletedAt'>[]): number {
  return round2(payments.filter((p) => !p.deletedAt).reduce((s, p) => s + p.amount, 0));
}

export interface OrderBalance {
  total: number;
  paid: number;
  deposit: number;
  remaining: number;
}

export function orderBalance(o: Pick<SalesOrder, 'lines' | 'discount'>, payments: Payment[]): OrderBalance {
  const live = payments.filter((p) => !p.deletedAt);
  const total = orderTotal(o);
  const paid = paidTotal(live);
  const deposit = paidTotal(live.filter((p) => p.isDeposit));
  return { total, paid, deposit, remaining: round2(total - paid) };
}

// ---------------------------------------------------------------------------
// Sayı ve para yazımı (Türkçe: "1.250,50")
// ---------------------------------------------------------------------------

export type NumberParse = { ok: true; value: number | null } | { ok: false; error: string };

/**
 * "1.250,50", "1250,5", "1250.5", "12,5" kabul edilir. Boş metin null döner.
 * Virgül varsa noktalar binlik ayracıdır; yalnızca nokta varsa ve 3 haneli gruplar halindeyse binliktir.
 */
export function parseDecimal(input: string, { allowZero = false } = {}): NumberParse {
  let text = input.trim().replace(/\s+/g, '').replace(/(TL|₺)$/i, '');
  if (text === '') return { ok: true, value: null };
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return { ok: false, error: 'Yalnızca sayı girin (ör. 1.250,50)' };
  const value = Number(text);
  if (!Number.isFinite(value)) return { ok: false, error: 'Geçersiz sayı' };
  if (value === 0 && !allowZero) return { ok: false, error: 'Sıfırdan büyük olmalı' };
  return { ok: true, value };
}

/** 1250.5 → "1.250,50"; tam sayıda kuruş yazılmaz: 1250 → "1.250" */
export function formatNumber(n: number | null | undefined, { cents = 'auto' as 'auto' | 'always' } = {}): string {
  if (n === null || n === undefined) return '';
  const negative = n < 0;
  const abs = Math.abs(Math.round(n * 100) / 100);
  const int = Math.floor(abs);
  const frac = Math.round((abs - int) * 100);
  const intText = String(int).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const showCents = cents === 'always' || frac !== 0;
  return (negative ? '-' : '') + intText + (showCents ? ',' + String(frac).padStart(2, '0') : '');
}

/** 1250.5 → "1.250,50 TL" */
export function formatTL(n: number | null | undefined): string {
  return `${formatNumber(n ?? 0, { cents: 'always' })} TL`;
}

/** Ürün adına göre önerilen fiyatlama şekli (hızlı kalem düğmeleri için). */
export const QUICK_PRODUCTS: { label: string; method: PricingMethod; pleatKey?: 'tul' | 'fon' }[] = [
  { label: 'Tül', method: 'meter_pleat', pleatKey: 'tul' },
  { label: 'Fon', method: 'meter_pleat', pleatKey: 'fon' },
  { label: 'Stor', method: 'm2' },
  { label: 'Zebra', method: 'm2' },
  { label: 'Plise', method: 'm2' },
  { label: 'Jaluzi', method: 'm2' },
  { label: 'Halı', method: 'm2' },
  { label: 'Korniş', method: 'meter' },
  { label: 'Aksesuar', method: 'piece' },
  { label: 'Montaj', method: 'piece' },
];
