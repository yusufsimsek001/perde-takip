/**
 * Sunucu adresi ve herkese açık (publishable) anahtar.
 * Bu anahtar tarayıcıda/uygulamada görünmek için tasarlanmıştır; veriyi koruyan satır güvenliğidir (RLS).
 * Gizli anahtar (secret / service_role) asla buraya veya depoya yazılmaz.
 * Ortam değişkenleri (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY) bu değerleri ezer;
 * EXPO_PUBLIC_LOCAL_ONLY=1 ile sunucusuz (yerel) mod zorlanır.
 */
export const SUPABASE_URL = 'https://gzkohoqpszrfmhmiqnbt.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_EiRqj18mmMS85wfiUVbnNA_IPVWcTLZ';
