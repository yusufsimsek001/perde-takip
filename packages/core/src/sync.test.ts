import { describe, expect, it } from 'vitest';
import { createLayer, createPanel, createWindow } from './measurement';
import {
  customerToRow,
  keepLocalWindowFields,
  mergePulled,
  rowToCustomer,
  rowToWindow,
  windowToRow,
} from './sync';

const NOW = '2026-12-10T10:00:00.000Z';

describe('satır dönüşümleri', () => {
  it('pencere sunucuya gidip geri gelince aynı kalır', () => {
    const w = {
      ...createWindow({ id: 'w1', roomId: 'r1', name: 'Pencere 1', order: 2, type: 'glass_balcony', now: NOW }),
      width: 320,
      heightLeft: 262.5,
      wallToWall: 410.5,
      panels: [{ ...createPanel('p1'), width: 80, height: 160, isOpening: true }],
      layers: [createLayer('l1', 'tul')],
      rod: { situation: 'existing' as const, kind: 'triple' as const, unsuitable: true, note: 'sökülecek' },
      measuredBy: 'Usta Can',
      measuredAt: NOW,
      version: 3,
    };
    const row = windowToRow(w);
    expect(row.base_version).toBe(3);
    expect(row.height_left).toBe(262.5);
    expect(row.wall_to_wall).toBe(410.5);
    expect(row).not.toHaveProperty('photos');
    // Sunucu numeric değerleri metin olarak da döndürebilir.
    const back = rowToWindow({ ...row, height_left: '262.50', version: 4, created_at: NOW, updated_at: NOW });
    expect(back).toMatchObject({
      id: 'w1',
      type: 'glass_balcony',
      width: 320,
      heightLeft: 262.5,
      heightRight: null,
      wallToWall: 410.5,
      order: 2,
      version: 4,
      measuredBy: 'Usta Can',
    });
    expect(back.panels[0]).toMatchObject({ width: 80, isOpening: true });
    expect(back.rod).toEqual(w.rod);
  });

  it('müşteri şubesiyle gönderilir', () => {
    const row = customerToRow({
      id: 'c1',
      branchId: 'b1',
      name: 'Ayşe',
      phones: ['0532'],
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(row).toMatchObject({ id: 'c1', branch_id: 'b1', base_version: null });
    expect(rowToCustomer({ ...row, version: 1, created_at: NOW, updated_at: NOW }).branchId).toBe('b1');
  });
});

describe('mergePulled', () => {
  const a = { id: 'a', v: 1 };
  const b = { id: 'b', v: 1 };

  it('sunucu kaydı yerel kaydın yerine geçer', () => {
    const out = mergePulled({ a, b }, [{ id: 'a', v: 2 }], new Set());
    expect(out.a?.v).toBe(2);
    expect(out.b).toBe(b);
  });

  it('gönderilmemiş yerel değişiklik ezilmez', () => {
    const out = mergePulled({ a }, [{ id: 'a', v: 2 }], new Set(['a']));
    expect(out.a?.v).toBe(1);
  });

  it('yeni kayıt eklenir, değişiklik yoksa aynı nesne döner', () => {
    const local = { a };
    expect(mergePulled(local, [{ id: 'c', v: 1 }], new Set()).c).toBeDefined();
    expect(mergePulled(local, [], new Set())).toBe(local);
  });

  it('pencerede cihazdaki fotoğraflar korunur', () => {
    const local = {
      ...createWindow({ id: 'w', roomId: 'r', name: 'P', order: 0, now: NOW }),
      photos: [{ id: 'f', uri: 'file://x', takenAt: NOW, takenBy: 'u' }],
    };
    const server = { ...local, photos: [], width: 100 };
    const out = mergePulled({ w: local }, [server], new Set(), keepLocalWindowFields);
    expect(out.w?.width).toBe(100);
    expect(out.w?.photos).toHaveLength(1);
  });
});
