import { describe, expect, it } from 'vitest';
import {
  checkWindow,
  createLayer,
  createPanel,
  createWindow,
  effectivePanelWidth,
  glassBalconyTotalWidth,
  openingPanelAutoNote,
} from './measurement';
import type { WindowMeasurement } from './model';
import { formatCm, parseCm } from './units';

const NOW = '2026-12-10T10:00:00.000Z';

function filledNormal(overrides: Partial<WindowMeasurement> = {}): WindowMeasurement {
  return {
    ...createWindow({ id: 'w1', roomId: 'r1', name: 'Pencere 1', order: 0, now: NOW }),
    width: 300,
    heightLeft: 262.5,
    heightRight: 263,
    corniceHeightLeft: 12,
    corniceHeightRight: 12,
    corniceGapLeft: 20,
    corniceGapRight: 21,
    rod: { situation: 'none_we_install', kind: 'double', unsuitable: false, note: '' },
    ...overrides,
  };
}

describe('parseCm', () => {
  it('virgüllü ve noktalı değeri kabul eder', () => {
    expect(parseCm('262,5')).toEqual({ ok: true, value: 262.5 });
    expect(parseCm('262.5')).toEqual({ ok: true, value: 262.5 });
    expect(parseCm(' 300 ')).toEqual({ ok: true, value: 300 });
  });
  it('boş metin girilmedi demektir', () => {
    expect(parseCm('')).toEqual({ ok: true, value: null });
  });
  it('harf, sıfır ve aşırı büyük değeri reddeder', () => {
    expect(parseCm('3m').ok).toBe(false);
    expect(parseCm('0').ok).toBe(false);
    expect(parseCm('-5').ok).toBe(false);
    expect(parseCm('5000').ok).toBe(false);
  });
  it('biçimlendirmede virgül kullanır', () => {
    expect(formatCm(262.5)).toBe('262,5');
    expect(formatCm(null)).toBe('');
  });
});

describe('cam balkon açılış penceresi', () => {
  it('açılış penceresinde en 1,5 cm eksik hesaplanır', () => {
    const p = { ...createPanel('p1'), width: 80, height: 150, isOpening: true };
    expect(effectivePanelWidth(p)).toBe(78.5);
    expect(openingPanelAutoNote(p)).toBe(
      'Açılış penceresi: girilen 80 cm, 1,5 cm düşülerek 78,5 cm hesaplandı.',
    );
  });
  it('normal panelde düşüm yapılmaz ve not çıkmaz', () => {
    const p = { ...createPanel('p1'), width: 80, height: 150 };
    expect(effectivePanelWidth(p)).toBe(80);
    expect(openingPanelAutoNote(p)).toBeNull();
  });
  it('toplam en düşümü içerir', () => {
    const panels = [
      { ...createPanel('a'), width: 80, height: 150 },
      { ...createPanel('b'), width: 80, height: 150, isOpening: true },
      { ...createPanel('c'), width: 80, height: 150 },
    ];
    expect(glassBalconyTotalWidth(panels)).toBe(238.5);
  });
  it('panel ekle önceki panelin ölçülerini kopyalar, açılış işaretini kopyalamaz', () => {
    const prev = { ...createPanel('a'), width: 80, height: 150, isOpening: true };
    const next = createPanel('b', prev);
    expect(next).toMatchObject({ width: 80, height: 150, isOpening: false });
  });
});

describe('checkWindow', () => {
  it('boş pencere "empty" görünür', () => {
    const w = createWindow({ id: 'w', roomId: 'r', name: 'P', order: 0, now: NOW });
    expect(checkWindow(w).status).toBe('empty');
  });

  it('tam doldurulmuş normal pencere "complete" olur', () => {
    const c = checkWindow(filledNormal());
    expect(c.missing).toEqual([]);
    expect(c.status).toBe('complete');
  });

  it('sağ kartonpiyer aralığı eksikse "incomplete" olur', () => {
    const c = checkWindow(filledNormal({ corniceGapRight: null }));
    expect(c.status).toBe('incomplete');
    expect(c.missing.map((m) => m.key)).toEqual(['corniceGapRight']);
  });

  it('balkon kapısında açılma yönü zorunludur', () => {
    const c = checkWindow(filledNormal({ type: 'balcony_door' }));
    expect(c.missing.map((m) => m.key)).toEqual(['doorSide']);
    expect(checkWindow(filledNormal({ type: 'balcony_door', doorSide: 'left' })).status).toBe(
      'complete',
    );
  });

  it('korniş durumu zorunludur', () => {
    const c = checkWindow(
      filledNormal({ rod: { situation: null, kind: null, unsuitable: false, note: '' } }),
    );
    expect(c.missing.map((m) => m.key)).toEqual(['rod']);
  });

  it('cam balkonda panel ölçüleri zorunludur, kartonpiyer alanları değildir', () => {
    const base = createWindow({
      id: 'w',
      roomId: 'r',
      name: 'Cam balkon',
      order: 0,
      type: 'glass_balcony',
      now: NOW,
    });
    const rod = { situation: 'existing' as const, kind: 'rail' as const, unsuitable: false, note: '' };
    expect(checkWindow({ ...base, rod }).missing.map((m) => m.key)).toEqual(['panels']);
    const withPanel = {
      ...base,
      rod,
      panels: [{ ...createPanel('p1'), width: 80, height: null }],
    };
    expect(checkWindow(withPanel).missing.map((m) => m.key)).toEqual(['panel:p1:height']);
  });

  it('sol/sağ yükseklik farkı eşiği aşınca yamuk duvar uyarısı verir', () => {
    const c = checkWindow(filledNormal({ heightLeft: 260, heightRight: 263 }));
    expect(c.warnings.map((x) => x.code)).toContain('skewed_wall');
    expect(c.warnings[0]?.message).toContain('notuna');
    const small = checkWindow(filledNormal({ heightLeft: 261, heightRight: 263 }));
    expect(small.warnings.map((x) => x.code)).not.toContain('skewed_wall');
  });

  it('üçlü kornişte tek katman varsa öneri uyarısı verir', () => {
    const c = checkWindow(
      filledNormal({
        rod: { situation: 'none_we_install', kind: 'triple', unsuitable: false, note: '' },
        layers: [createLayer('l1', 'tul')],
      }),
    );
    expect(c.warnings.map((x) => x.code)).toContain('triple_rod_layers');
  });
});

describe('createLayer', () => {
  it('tülde firmanın varsayılan pile oranı gelir, storda pile sorulmaz', () => {
    expect(createLayer('l', 'tul').pleatRatio).toBe(3);
    expect(createLayer('l', 'stor').pleatRatio).toBeNull();
  });
});
