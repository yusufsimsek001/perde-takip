import {
  DEFAULT_SETTINGS,
  isPleatedLayer,
  type GlassPanel,
  type Id,
  type Layer,
  type LayerKind,
  type MeasurementSettings,
  type WindowMeasurement,
  type WindowType,
} from './model';
import { formatCm } from './units';

/** Çizimdeki harfli ölçü alanları. */
export type DimensionField =
  | 'width'
  | 'heightLeft'
  | 'heightRight'
  | 'corniceGapLeft'
  | 'corniceGapRight'
  | 'corniceHeightLeft'
  | 'corniceHeightRight';

export interface DimensionInfo {
  field: DimensionField;
  letter: string;
  label: string;
  hint: string;
}

/** Harf sırası çizimle aynıdır: A en, B/C yükseklik, D/E kartonpiyer aralığı, F/G kartonpiyer yüksekliği. */
export const DIMENSIONS: DimensionInfo[] = [
  { field: 'width', letter: 'A', label: 'En', hint: 'Pencerenin / perde alanının eni' },
  { field: 'heightLeft', letter: 'B', label: 'Yükseklik sol', hint: 'Sol uçtan ölçülen yükseklik' },
  { field: 'heightRight', letter: 'C', label: 'Yükseklik sağ', hint: 'Sağ uçtan ölçülen yükseklik' },
  {
    field: 'corniceGapLeft',
    letter: 'D',
    label: 'Kartonpiyer aralığı sol',
    hint: 'Pencere duvarından kartonpiyere yatay mesafe (genelde ~20 cm)',
  },
  {
    field: 'corniceGapRight',
    letter: 'E',
    label: 'Kartonpiyer aralığı sağ',
    hint: 'Pencere duvarından kartonpiyere yatay mesafe (genelde ~20 cm)',
  },
  {
    field: 'corniceHeightLeft',
    letter: 'F',
    label: 'Kartonpiyer yüksekliği sol',
    hint: 'Kornişin nasıl takılacağını (aparat gerekip gerekmediğini) belirler',
  },
  {
    field: 'corniceHeightRight',
    letter: 'G',
    label: 'Kartonpiyer yüksekliği sağ',
    hint: 'Kornişin nasıl takılacağını (aparat gerekip gerekmediğini) belirler',
  },
];

export function dimensionInfo(field: DimensionField): DimensionInfo {
  const info = DIMENSIONS.find((d) => d.field === field);
  if (!info) throw new Error(`Bilinmeyen alan: ${field}`);
  return info;
}

/** Pencere tipine göre zorunlu ölçü alanları. */
export function requiredDimensions(type: WindowType): DimensionField[] {
  if (type === 'glass_balcony') return [];
  return DIMENSIONS.map((d) => d.field);
}

/** Pencere tipine göre gösterilen ölçü alanları (cam balkonda kartonpiyer alanları isteğe bağlı). */
export function visibleDimensions(type: WindowType): DimensionField[] {
  if (type === 'glass_balcony') {
    return ['corniceGapLeft', 'corniceGapRight', 'corniceHeightLeft', 'corniceHeightRight'];
  }
  return DIMENSIONS.map((d) => d.field);
}

// ---------------------------------------------------------------------------
// Cam balkon panelleri
// ---------------------------------------------------------------------------

/**
 * Panelin hesapta kullanılacak eni.
 * Açılış penceresinde girilen en, firma ayarındaki kadar (varsayılan 1,5 cm) eksik hesaplanır.
 */
export function effectivePanelWidth(
  panel: GlassPanel,
  settings: MeasurementSettings = DEFAULT_SETTINGS,
): number | null {
  if (panel.width === null) return null;
  if (!panel.isOpening) return panel.width;
  return round2(panel.width - settings.openingPanelDeductionCm);
}

/** Açılış penceresi için panelin altına düşen otomatik not. Açılış değilse null. */
export function openingPanelAutoNote(
  panel: GlassPanel,
  settings: MeasurementSettings = DEFAULT_SETTINGS,
): string | null {
  if (!panel.isOpening) return null;
  const d = formatCm(settings.openingPanelDeductionCm);
  if (panel.width === null) {
    return `Açılış penceresi: en ${d} cm eksik hesaplanacak.`;
  }
  return `Açılış penceresi: girilen ${formatCm(panel.width)} cm, ${d} cm düşülerek ${formatCm(
    effectivePanelWidth(panel, settings),
  )} cm hesaplandı.`;
}

/** Cam balkonun toplam (hesaplanan) eni. Eksik panel varsa null. */
export function glassBalconyTotalWidth(
  panels: GlassPanel[],
  settings: MeasurementSettings = DEFAULT_SETTINGS,
): number | null {
  if (panels.length === 0) return null;
  let sum = 0;
  for (const p of panels) {
    const w = effectivePanelWidth(p, settings);
    if (w === null) return null;
    sum += w;
  }
  return round2(sum);
}

// ---------------------------------------------------------------------------
// Kontrol: eksik alanlar ve uyarılar
// ---------------------------------------------------------------------------

export interface MissingItem {
  /** Alan anahtarı: boyut alanı, "doorSide", "rod", "panels", "panel:<id>:width" ... */
  key: string;
  message: string;
}

export type WarningCode = 'skewed_wall' | 'narrow_gap' | 'triple_rod_layers' | 'opening_panel';

export interface MeasurementWarning {
  code: WarningCode;
  message: string;
  /** Uyarının ilgili olduğu alanlar (çizimde vurgulamak için). */
  fields: string[];
}

export type WindowStatus = 'empty' | 'incomplete' | 'complete';

export interface WindowCheck {
  status: WindowStatus;
  missing: MissingItem[];
  warnings: MeasurementWarning[];
}

/** Sol/sağ farkı (mutlak). Biri eksikse null. */
export function sideDifference(left: number | null, right: number | null): number | null {
  if (left === null || right === null) return null;
  return round2(Math.abs(left - right));
}

export function checkWindow(
  w: WindowMeasurement,
  settings: MeasurementSettings = DEFAULT_SETTINGS,
): WindowCheck {
  const missing: MissingItem[] = [];
  const warnings: MeasurementWarning[] = [];

  for (const field of requiredDimensions(w.type)) {
    if (w[field] === null) {
      const info = dimensionInfo(field);
      missing.push({ key: field, message: `${info.letter} – ${info.label} girilmedi` });
    }
  }

  if (w.type === 'balcony_door' && w.doorSide === null) {
    missing.push({ key: 'doorSide', message: 'Kapının açılma yönü seçilmedi' });
  }

  if (w.type === 'glass_balcony') {
    if (w.panels.length === 0) {
      missing.push({ key: 'panels', message: 'En az bir panel ekleyin' });
    }
    w.panels.forEach((p, i) => {
      if (p.width === null) {
        missing.push({ key: `panel:${p.id}:width`, message: `${i + 1}. panelin eni girilmedi` });
      }
      if (p.height === null) {
        missing.push({ key: `panel:${p.id}:height`, message: `${i + 1}. panelin yüksekliği girilmedi` });
      }
    });
    const openings = w.panels.filter((p) => p.isOpening).length;
    if (openings > 0) {
      warnings.push({
        code: 'opening_panel',
        message: `${openings} açılış penceresinde en ${formatCm(
          settings.openingPanelDeductionCm,
        )} cm eksik hesaplandı.`,
        fields: w.panels.filter((p) => p.isOpening).map((p) => `panel:${p.id}:width`),
      });
    }
  }

  if (w.rod.situation === null) {
    missing.push({ key: 'rod', message: 'Korniş durumu seçilmedi' });
  } else if (w.rod.kind === null) {
    missing.push({ key: 'rod', message: 'Korniş çeşidi seçilmedi' });
  }

  // Yamuk duvar: sol/sağ yükseklik farkı eşiği aşıyor mu?
  const heightDiff = sideDifference(w.heightLeft, w.heightRight);
  if (heightDiff !== null && heightDiff > settings.skewThresholdCm) {
    warnings.push({
      code: 'skewed_wall',
      message: `Yamuk duvar: sol ve sağ yükseklik arasında ${formatCm(heightDiff)} cm fark var.${
        w.note.trim() === '' ? ' Lütfen pencere notuna açıklama yazın.' : ''
      }`,
      fields: ['heightLeft', 'heightRight'],
    });
  }

  // Üçlü korniş: iki perde katmanı önerilir.
  if (w.rod.kind === 'triple' && w.layers.length < 2) {
    warnings.push({
      code: 'triple_rod_layers',
      message: 'Üçlü korniş seçildi: genelde en az iki perde katmanı (ör. tül + fon) eklenir.',
      fields: ['layers'],
    });
  }

  const hasAnyInput =
    DIMENSIONS.some((d) => w[d.field] !== null) ||
    w.panels.length > 0 ||
    w.layers.length > 0 ||
    w.rod.situation !== null ||
    w.note.trim() !== '' ||
    w.photos.length > 0;

  const status: WindowStatus = !hasAnyInput ? 'empty' : missing.length > 0 ? 'incomplete' : 'complete';
  return { status, missing, warnings };
}

// ---------------------------------------------------------------------------
// Yeni kayıt oluşturucular
// ---------------------------------------------------------------------------

export function createWindow(params: {
  id: Id;
  roomId: Id;
  name: string;
  order: number;
  type?: WindowType;
  now: string;
}): WindowMeasurement {
  return {
    id: params.id,
    roomId: params.roomId,
    name: params.name,
    order: params.order,
    type: params.type ?? 'normal',
    width: null,
    heightLeft: null,
    heightRight: null,
    corniceHeightLeft: null,
    corniceHeightRight: null,
    corniceGapLeft: null,
    corniceGapRight: null,
    doorSide: null,
    doorNote: '',
    panels: [],
    rod: { situation: null, kind: null, unsuitable: false, note: '' },
    bracket: { needed: null, type: '', quantity: null },
    layers: [],
    note: '',
    photos: [],
    measuredBy: '',
    measuredAt: null,
    createdAt: params.now,
    updatedAt: params.now,
  };
}

export function createPanel(id: Id, copyFrom?: GlassPanel): GlassPanel {
  // "Panel ekle" hızlı giriş: önceki panelin yüksekliği ve eni kopyalanır, açılış işareti kopyalanmaz.
  return {
    id,
    width: copyFrom?.width ?? null,
    height: copyFrom?.height ?? null,
    isOpening: false,
    note: '',
  };
}

export function createLayer(
  id: Id,
  kind: LayerKind,
  settings: MeasurementSettings = DEFAULT_SETTINGS,
): Layer {
  return {
    id,
    kind,
    pleatRatio: isPleatedLayer(kind) ? settings.defaultPleatRatios[kind] ?? null : null,
    panelCount: null,
    note: '',
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
