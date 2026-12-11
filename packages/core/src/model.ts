/**
 * Müşteri → Adres → Oda → Pencere → Katman zinciri.
 * Tüm ölçüler cm cinsindedir. Girilmemiş ölçü `null` olarak tutulur.
 */

export type Id = string;
export type IsoDate = string;

/** Sunucuyla eşitlenen her kaydın ortak alanları. */
export interface SyncMeta {
  /** Sunucudaki sürüm; hiç gönderilmemiş kayıtta yok. */
  version?: number;
}

export interface Customer extends SyncMeta {
  id: Id;
  /** Müşterinin bağlı olduğu şube (sunucu modunda zorunlu). */
  branchId?: Id;
  name: string;
  phones: string[];
  email?: string;
  note?: string;
  /** KVKK aydınlatma onayı: tarih ve metin sürümü. */
  kvkkConsent?: { at: IsoDate; textVersion: string; by: string } | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  deletedAt?: IsoDate | null;
}

export interface Address extends SyncMeta {
  id: Id;
  customerId: Id;
  /** Ev, yazlık, iş yeri... */
  label: string;
  text: string;
  city?: string;
  district?: string;
  createdAt: IsoDate;
  updatedAt?: IsoDate;
  deletedAt?: IsoDate | null;
}

export interface Room extends SyncMeta {
  id: Id;
  addressId: Id;
  /** Salon, yatak odası 1... */
  name: string;
  order: number;
  createdAt: IsoDate;
  updatedAt?: IsoDate;
  /** Kayıtlar fiziksel olarak silinmez; silindi işaretiyle gizlenir. */
  deletedAt?: IsoDate | null;
}

export type WindowType = 'normal' | 'balcony_door' | 'glass_balcony';

export const WINDOW_TYPE_LABELS: Record<WindowType, string> = {
  normal: 'Normal pencere',
  balcony_door: 'Balkon kapısı',
  glass_balcony: 'Cam balkon',
};

/** Korniş: mevcut mu, yoksa biz mi takacağız; çeşidi ne. */
export type RodSituation = 'none_we_install' | 'existing';
export type RodKind = 'single' | 'double' | 'triple' | 'iron' | 'rail' | 'motorized';

export const ROD_SITUATION_LABELS: Record<RodSituation, string> = {
  none_we_install: 'Yok, biz takacağız',
  existing: 'Mevcut korniş var',
};

export const ROD_KIND_LABELS: Record<RodKind, string> = {
  single: 'Tekli',
  double: 'İkili',
  triple: 'Üçlü',
  iron: 'Demir korniş',
  rail: 'Ray',
  motorized: 'Motorlu',
};

export interface Rod {
  situation: RodSituation | null;
  kind: RodKind | null;
  /** "Mevcut sistem uygun değil" işareti (yalnızca mevcut kornişte anlamlı). */
  unsuitable: boolean;
  note: string;
}

export interface Bracket {
  /** null: henüz karar verilmedi, false: aparat gerekmez. */
  needed: boolean | null;
  /** Aparat tipi (ileride katalogdan seçilecek). */
  type: string;
  quantity: number | null;
}

export type LayerKind = 'tul' | 'fon' | 'stor' | 'plise' | 'zebra' | 'jaluzi' | 'gunesik';

export const LAYER_KIND_LABELS: Record<LayerKind, string> = {
  tul: 'Tül',
  fon: 'Fon',
  stor: 'Stor',
  plise: 'Plise',
  zebra: 'Zebra',
  jaluzi: 'Jaluzi',
  gunesik: 'Güneşlik',
};

export interface Layer {
  id: Id;
  kind: LayerKind;
  /** Pile oranı; yalnızca metre × pile ile hesaplanan katmanlarda (tül, fon, güneşlik). */
  pleatRatio: number | null;
  /** Kanat sayısı. */
  panelCount: number | null;
  note: string;
}

/** Cam balkon paneli. */
export interface GlassPanel {
  id: Id;
  /** Girilen en (cm). Açılış penceresinde düşüm ayrıca hesaplanır. */
  width: number | null;
  height: number | null;
  /** Açılış penceresi (açılan kanat) mi? Yalnızca işaret ve not; ölçüden düşüm yapılmaz. */
  isOpening: boolean;
  note: string;
}

export interface Photo {
  id: Id;
  uri: string;
  takenAt: IsoDate;
  takenBy: string;
}

export type DoorSide = 'left' | 'right';

export const DOOR_SIDE_LABELS: Record<DoorSide, string> = {
  left: 'Sola açılır',
  right: 'Sağa açılır',
};

export interface WindowMeasurement extends SyncMeta {
  id: Id;
  roomId: Id;
  name: string;
  order: number;
  type: WindowType;

  /** A: En */
  width: number | null;
  /** B: Yükseklik sol (yerden kartonpiyere / tavana) */
  heightLeft: number | null;
  /** C: Yükseklik sağ */
  heightRight: number | null;
  /** F: Kartonpiyer yüksekliği sol */
  corniceHeightLeft: number | null;
  /** G: Kartonpiyer yüksekliği sağ */
  corniceHeightRight: number | null;
  /** D: Kartonpiyer aralığı sol – pencere duvarından kartonpiyere yatay mesafe */
  corniceGapLeft: number | null;
  /** E: Kartonpiyer aralığı sağ */
  corniceGapRight: number | null;
  /** H: Duvardan duvara – pencerenin bulunduğu duvarın bir yan duvardan diğerine eni */
  wallToWall: number | null;

  /** Balkon kapısı */
  doorSide: DoorSide | null;
  doorNote: string;

  /** Cam balkon */
  panels: GlassPanel[];

  rod: Rod;
  bracket: Bracket;
  layers: Layer[];

  note: string;
  photos: Photo[];

  /** Ölçüyü alan kişi ve tarih */
  measuredBy: string;
  measuredAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  deletedAt?: IsoDate | null;
}

/** Firma ayarları (ölçüyü etkileyenler). */
export interface MeasurementSettings {
  /** Sol/sağ yükseklik farkı bu değeri aşarsa "yamuk duvar" uyarısı (cm). */
  skewThresholdCm: number;
  /** Katman türüne göre varsayılan pile oranı. */
  defaultPleatRatios: Partial<Record<LayerKind, number>>;
}

export const DEFAULT_SETTINGS: MeasurementSettings = {
  skewThresholdCm: 2,
  defaultPleatRatios: { tul: 3, fon: 2.5, gunesik: 2.5 },
};

/** Pile oranı sorulan katmanlar (metre × pile ile fiyatlanır). */
export const PLEATED_LAYER_KINDS: LayerKind[] = ['tul', 'fon', 'gunesik'];

export function isPleatedLayer(kind: LayerKind): boolean {
  return PLEATED_LAYER_KINDS.includes(kind);
}
