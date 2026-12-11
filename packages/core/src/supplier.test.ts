import { describe, expect, it } from 'vitest';
import {
  addDays,
  cargoTrackingUrl,
  compareSupplierOrders,
  expectedLabel,
  formatDay,
  isDueThisWeek,
  isLate,
  nextSupplierStatus,
  parseDay,
  type SupplierOrder,
} from './supplier';
import { rowToSupplierOrder, supplierOrderToRow } from './sync';

const TODAY = '2026-12-11';

function order(p: Partial<SupplierOrder>): SupplierOrder {
  return {
    id: 'o1',
    customerId: 'c1',
    supplier: 'Kartela A.Ş.',
    items: 'Tül 4021, 9 m',
    status: 'ordered',
    orderedAt: TODAY,
    expectedAt: null,
    arrivedAt: null,
    cargoCompany: '',
    trackingNo: '',
    note: '',
    createdAt: '2026-12-11T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
    ...p,
  };
}

describe('tarih', () => {
  it('gün.ay.yıl yazımlarını okur', () => {
    expect(parseDay('18.12.2026', TODAY)).toEqual({ ok: true, value: '2026-12-18' });
    expect(parseDay('5/1/27', TODAY)).toEqual({ ok: true, value: '2027-01-05' });
    expect(parseDay('18.12', TODAY)).toEqual({ ok: true, value: '2026-12-18' });
    expect(parseDay('', TODAY)).toEqual({ ok: true, value: null });
    expect(parseDay('31.02.2026', TODAY).ok).toBe(false);
    expect(parseDay('yarın', TODAY).ok).toBe(false);
  });

  it('gün ekler ve biçimler', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(formatDay('2026-01-05')).toBe('05.01.2026');
  });
});

describe('durum', () => {
  it('sıradaki durum', () => {
    expect(nextSupplierStatus('ordered')).toBe('in_production');
    expect(nextSupplierStatus('shipped')).toBe('arrived');
    expect(nextSupplierStatus('arrived')).toBeNull();
  });

  it('gecikme ve bu hafta', () => {
    expect(isLate(order({ expectedAt: '2026-12-10' }), TODAY)).toBe(true);
    expect(isLate(order({ expectedAt: '2026-12-10', status: 'arrived' }), TODAY)).toBe(false);
    expect(isLate(order({ expectedAt: TODAY }), TODAY)).toBe(false);
    expect(isDueThisWeek(order({ expectedAt: '2026-12-18' }), TODAY)).toBe(true);
    expect(isDueThisWeek(order({ expectedAt: '2026-12-19' }), TODAY)).toBe(false);
    expect(expectedLabel(order({ expectedAt: '2026-12-08' }), TODAY)).toBe('3 gün gecikti (08.12.2026)');
    expect(expectedLabel(order({ expectedAt: TODAY }), TODAY)).toBe('Bugün gelmesi bekleniyor');
  });

  it('gecikenler ve en yakın tarih önce, gelenler sonda', () => {
    const list = [
      order({ id: 'gelen', status: 'arrived', arrivedAt: TODAY }),
      order({ id: 'tarihsiz' }),
      order({ id: 'sonra', expectedAt: '2026-12-20' }),
      order({ id: 'geciken', expectedAt: '2026-12-01' }),
    ].sort(compareSupplierOrders);
    expect(list.map((o) => o.id)).toEqual(['geciken', 'sonra', 'tarihsiz', 'gelen']);
  });
});

describe('satır dönüşümü', () => {
  it('sunucuya gidip geri gelince aynı kalır', () => {
    const o = order({ status: 'shipped', expectedAt: '2026-12-15', cargoCompany: 'Yurtiçi', trackingNo: '123', version: 2 });
    const row = supplierOrderToRow(o);
    expect(row.base_version).toBe(2);
    const back = rowToSupplierOrder({ ...row, created_at: o.createdAt, updated_at: o.updatedAt, version: 2 });
    expect(back).toEqual({ ...o, deletedAt: null });
  });

  it('bilinmeyen durum "sipariş verildi" sayılır', () => {
    expect(rowToSupplierOrder({ id: 'x', status: 'garip' }).status).toBe('ordered');
  });
});

describe('kargo takip bağlantısı', () => {
  it('takip numarasından bağlantı', () => {
    expect(cargoTrackingUrl(' 1234 5678 ')).toBe('https://t.17track.net/tr#nums=1234%205678');
    expect(cargoTrackingUrl('')).toBeNull();
  });
});
