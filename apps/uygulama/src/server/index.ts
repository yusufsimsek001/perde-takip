import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export * from './types';

const localOnly = process.env.EXPO_PUBLIC_LOCAL_ONLY === '1';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL || SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY;

/**
 * Sunucu ayarları yoksa (veya EXPO_PUBLIC_LOCAL_ONLY=1 ise) uygulama "yerel mod"da çalışır:
 * giriş yok, veriler yalnızca bu cihazda.
 */
export const backend: Backend | null = !localOnly && url && anonKey ? createSupabaseBackend(url, anonKey) : null;
