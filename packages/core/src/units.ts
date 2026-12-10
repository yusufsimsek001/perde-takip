/**
 * Ölçü birimi her yerde santimetredir (cm).
 * Usta "262,5" veya "262.5" yazabilir; ikisi de kabul edilir.
 */

/** Makul bir pencere/duvar ölçüsünün üst sınırı (cm). */
export const MAX_CM = 2000;

export type ParseResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

/**
 * Kullanıcının yazdığı metni cm değerine çevirir.
 * Boş metin `null` (girilmedi) döner.
 */
export function parseCm(input: string): ParseResult {
  const text = input.trim().replace(/\s+/g, '');
  if (text === '') return { ok: true, value: null };
  if (!/^\d+([.,]\d{0,2})?$/.test(text)) {
    return { ok: false, error: 'Yalnızca sayı girin (ör. 262,5)' };
  }
  const value = Number(text.replace(',', '.'));
  if (!Number.isFinite(value)) return { ok: false, error: 'Geçersiz sayı' };
  if (value <= 0) return { ok: false, error: 'Ölçü sıfırdan büyük olmalı' };
  if (value > MAX_CM) return { ok: false, error: `Ölçü ${MAX_CM} cm'den büyük olamaz` };
  return { ok: true, value };
}

/** 262.5 → "262,5"; null → "" */
export function formatCm(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('.', ',');
}

/** 262.5 → "262,5 cm"; null → "—" */
export function formatCmLabel(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${formatCm(value)} cm`;
}
