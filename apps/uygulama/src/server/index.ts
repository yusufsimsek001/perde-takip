import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export * from './types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Sunucu ayarları yoksa uygulama "yerel mod"da çalışır: giriş yok, veriler yalnızca bu cihazda.
 */
export const backend: Backend | null = url && anonKey ? createSupabaseBackend(url, anonKey) : null;
