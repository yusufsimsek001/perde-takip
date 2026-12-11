import { describe, expect, it } from 'vitest';
import {
  createOrderLine,
  formatNumber,
  formatTL,
  lineQuantity,
  lineTotal,
  orderBalance,
  parseDecimal,
  type Payment,
  type SalesOrder,
} from './sales';
import { paymentToRow, rowToPayment, rowToSalesOrder, salesOrderToRow } from './sync';

const T = '2026-12-11T10:00:00.000Z';

function pay(p: Partial<Payment>): Payment {
  return {
    id: 'p1', salesOrderId: 's1', customerId: 'c1', amount: 0, method: 'cash', paidAt: '2026-12-11',
    isDeposit: false, note: '', createdAt: T, updatedAt: T, ...p,
  };
}

describe('fiyat hesabı', () => {
  it('tül: en × pile = metre, × birim fiyat', () => {
    const l = { ...createOrderLine('l1', 'meter_pleat', 'Tül', 3), width: 3.2, unitPrice: 250 };
    expect(lineQuantity(l)).toBe(9.6);
    expect(lineTotal(l)).toBe(2400);
  });

  it('stor: en × boy = m²', () => {
    const l = { ...createOrderLine('l1', 'm2'), width: 1.5, height: 2.2, unitPrice: 600 };
    expect(lineQuantity(l)).toBe(3.3);
    expect(lineTotal(l)).toBe(1980);
  });

  it('miktar elle girilebilir', () => {
    expect(lineTotal({ ...createOrderLine('l1', 'm2'), quantity: 4.25, unitPrice: 100 })).toBe(425);
    expect(lineTotal({ ...createOrderLine('l1', 'piece'), quantity: 2, unitPrice: 150 })).toBe(300);
    expect(lineTotal({ ...createOrderLine('l1', 'meter'), quantity: 3.3 })).toBe(0);
  });

  it('toplam, indirim, kapora ve kalan', () => {
    const o: Pick<SalesOrder, 'lines' | 'discount'> = {
      lines: [
        { ...createOrderLine('a', 'meter_pleat', 'Tül', 3), width: 3.2, unitPrice: 250 },
        { ...createOrderLine('b', 'meter'), quantity: 3.3, unitPrice: 300 },
      ],
      discount: 390,
    };
    const b = orderBalance(o, [
      pay({ id: 'k', amount: 1000, isDeposit: true }),
      pay({ id: 'x', amount: 500, method: 'card' }),
      pay({ id: 'silinen', amount: 9999, deletedAt: T }),
    ]);
    expect(b).toEqual({ total: 3000, paid: 1500, deposit: 1000, remaining: 1500 });
  });
});

describe('sayı yazımı', () => {
  it('Türkçe yazımları okur', () => {
    expect(parseDecimal('1.250,50')).toEqual({ ok: true, value: 1250.5 });
    expect(parseDecimal('1250,5')).toEqual({ ok: true, value: 1250.5 });
    expect(parseDecimal('12.5')).toEqual({ ok: true, value: 12.5 });
    expect(parseDecimal('1.250')).toEqual({ ok: true, value: 1250 });
    expect(parseDecimal('2.500 TL')).toEqual({ ok: true, value: 2500 });
    expect(parseDecimal('')).toEqual({ ok: true, value: null });
    expect(parseDecimal('abc').ok).toBe(false);
    expect(parseDecimal('0').ok).toBe(false);
    expect(parseDecimal('0', { allowZero: true })).toEqual({ ok: true, value: 0 });
  });

  it('biçimler', () => {
    expect(formatTL(1250.5)).toBe('1.250,50 TL');
    expect(formatTL(1234567)).toBe('1.234.567,00 TL');
    expect(formatNumber(9.6)).toBe('9,60');
    expect(formatNumber(3)).toBe('3');
  });
});

describe('satır dönüşümü', () => {
  it('sipariş ve ödeme sunucuya gidip geri gelince aynı kalır', () => {
    const o: SalesOrder = {
      id: 's1', customerId: 'c1', title: 'Salon', orderDate: '2026-12-11',
      lines: [{ ...createOrderLine('a', 'm2'), width: 1.5, height: 2, unitPrice: 500 }],
      discount: 100, paymentPlan: 'installment', dueDate: '2027-01-11', installments: 3, note: '',
      createdAt: T, updatedAt: T, version: 2,
    };
    expect(rowToSalesOrder({ ...salesOrderToRow(o), created_at: T, updated_at: T, version: 2 })).toEqual({ ...o, deletedAt: null });
    const p = pay({ amount: 1000, isDeposit: true, version: 1 });
    expect(rowToPayment({ ...paymentToRow(p), amount: '1000.00', created_at: T, updated_at: T, version: 1 })).toEqual({ ...p, deletedAt: null });
  });
});
