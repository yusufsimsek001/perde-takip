import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Row, SyncTable } from '@perde/core';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import type { AppNotification, Backend, Branch, Conflict, Invitation, Membership, Role, SessionUser } from './types';

/** Supabase uygulaması. Sağlayıcıya özel kodun tamamı bu dosyadadır. */
export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const db: SupabaseClient = createClient(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });

  const toUser = (u: User | null | undefined): SessionUser | null =>
    u ? { id: u.id, email: u.email ?? '' } : null;

  const check = <T>(res: { data: T; error: { message: string } | null } | { data: unknown; error: { message: string } }): T => {
    if (res.error) throw new Error(translate(res.error.message));
    return res.data as T;
  };

  const mapMember = (r: Record<string, any>, company?: Record<string, any> | null): Membership => ({
    userId: r.user_id,
    companyId: r.company_id,
    companyName: company?.name ?? '',
    fullName: r.full_name,
    email: r.email ?? null,
    roles: r.roles ?? [],
    branchIds: r.branch_ids ?? [],
    active: r.active,
    ...accessOf(company),
  });

  return {
    name: 'Supabase',

    async getUser() {
      const { data } = await db.auth.getSession();
      return toUser(data.session?.user);
    },

    onAuthChange(cb) {
      const { data } = db.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)));
      return () => data.subscription.unsubscribe();
    },

    async signIn(email, password) {
      check(await db.auth.signInWithPassword({ email: email.trim(), password }));
    },

    async signUp(email, password) {
      // Web'de onay e-postasındaki bağlantı, kaydın yapıldığı adrese (ör. GitHub Pages) geri döner.
      const emailRedirectTo =
        Platform.OS === 'web' && typeof window !== 'undefined'
          ? window.location.origin + (process.env.EXPO_PUBLIC_BASE_URL ?? '') + '/'
          : undefined;
      const data = check<{ session: unknown }>(
        await db.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo } }),
      );
      return { needsConfirmation: !data.session };
    },

    async signOut() {
      await db.auth.signOut();
    },

    async deleteAccount() {
      check(await db.rpc('delete_my_account'));
      // Hesap sunucuda silindi; cihazdaki oturumu da kapat (sunucu artık tanımadığı için hata verebilir).
      await db.auth.signOut({ scope: 'local' }).catch(() => {});
    },

    async getMembership() {
      const user = toUser((await db.auth.getSession()).data.session?.user);
      if (!user) return null;
      const rows = check(
        await db.from('membership').select('*, company:company_id(name, trial_ends_at, paid_until)').eq('user_id', user.id).limit(1),
      ) as Record<string, any>[];
      const r = rows[0];
      return r ? mapMember(r, r.company) : null;
    },

    async createCompany(companyName, branchName, fullName) {
      check(
        await db.rpc('create_company', {
          p_company_name: companyName,
          p_branch_name: branchName,
          p_full_name: fullName,
        }),
      );
    },

    async acceptInvitation() {
      const id = check(await db.rpc('accept_invitation'));
      return Boolean(id);
    },

    async listBranches() {
      const rows = check(await db.from('branch').select('id, name').order('created_at')) as Branch[];
      return rows;
    },

    async addBranch(name) {
      const m = await this.getMembership();
      if (!m) throw new Error('Firma bulunamadı');
      check(await db.from('branch').insert({ company_id: m.companyId, name }));
    },

    async listMembers() {
      const rows = check(await db.from('membership').select('*').order('created_at')) as Record<string, any>[];
      return rows.map((r) => mapMember(r));
    },

    async updateMember(userId, patch) {
      const body: Record<string, unknown> = {};
      if (patch.roles) body.roles = patch.roles;
      if (patch.branchIds) body.branch_ids = patch.branchIds;
      if (patch.active !== undefined) body.active = patch.active;
      check(await db.from('membership').update(body).eq('user_id', userId));
    },

    async listInvitations() {
      const rows = check(
        await db.from('invitation').select('*').is('accepted_at', null).order('created_at', { ascending: false }),
      ) as Record<string, any>[];
      return rows.map(
        (r): Invitation => ({
          id: r.id,
          email: r.email,
          fullName: r.full_name,
          roles: r.roles as Role[],
          branchIds: r.branch_ids,
          createdAt: r.created_at,
          acceptedAt: r.accepted_at,
        }),
      );
    },

    async invite(input) {
      const m = await this.getMembership();
      if (!m) throw new Error('Firma bulunamadı');
      check(
        await db.from('invitation').insert({
          company_id: m.companyId,
          email: input.email.trim().toLowerCase(),
          full_name: input.fullName.trim(),
          roles: input.roles,
          branch_ids: input.branchIds,
          created_by: m.userId,
        }),
      );
    },

    async cancelInvitation(id) {
      // Davet silinmez; kabul edilmiş gibi kapatılır.
      check(await db.from('invitation').update({ accepted_at: new Date().toISOString() }).eq('id', id));
    },

    async push(table: SyncTable, rows: Row[]) {
      if (rows.length === 0) return { applied: [], conflicts: [] };
      const data = check(await db.rpc('push_changes', { p_table: table, p_rows: rows })) as {
        applied: string[];
        conflicts: string[];
      };
      return data;
    },

    async pull(table: SyncTable, since: string | null, limit: number) {
      let q = db.from(table).select('*').order('updated_at', { ascending: true }).limit(limit);
      if (since) q = q.gte('updated_at', since);
      return check(await q) as Row[];
    },

    async listNotifications(limit) {
      const rows = check(
        await db.from('notification').select('*').order('created_at', { ascending: false }).limit(limit),
      ) as Record<string, any>[];
      return rows.map(
        (r): AppNotification => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          body: r.body ?? '',
          link: r.link ?? null,
          createdAt: r.created_at,
          readAt: r.read_at ?? null,
        }),
      );
    },

    async markNotificationsRead() {
      check(await db.from('notification').update({ read_at: new Date().toISOString() }).is('read_at', null));
    },

    async listConflicts() {
      const rows = check(
        await db.from('sync_conflict').select('*').is('resolved_at', null).order('created_at', { ascending: false }),
      ) as Record<string, any>[];
      return rows.map(
        (r): Conflict => ({
          id: r.id,
          tableName: r.table_name,
          recordId: r.record_id,
          serverRow: r.server_row,
          clientRow: r.client_row,
          createdAt: r.created_at,
        }),
      );
    },

    async resolveConflict(id) {
      check(await db.from('sync_conflict').update({ resolved_at: new Date().toISOString() }).eq('id', id));
    },
  };
}

/** Deneme bitişi ile ödenmiş sürenin hangisi daha geçse kullanım o ana kadar sürer. */
function accessOf(company?: Record<string, any> | null): { accessUntil: string | null; onTrial: boolean } {
  const trial: string | null = company?.trial_ends_at ?? null;
  const paid: string | null = company?.paid_until ?? null;
  if (!trial && !paid) return { accessUntil: null, onTrial: false };
  if (paid && (!trial || new Date(paid) > new Date(trial))) return { accessUntil: paid, onTrial: false };
  return { accessUntil: trial, onTrial: true };
}

/** Sık görülen sunucu hatalarını Türkçeye çevirir. */
function translate(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (m.includes('email not confirmed')) return 'E-posta adresi henüz onaylanmamış. Gelen kutunuzu kontrol edin.';
  if (m.includes('user already registered')) return 'Bu e-posta ile zaten kayıt var. Giriş yapın.';
  if (m.includes('password should be at least')) return 'Şifre en az 6 karakter olmalı.';
  if (m.includes('row-level security') || m.includes('permission denied')) return 'Bu işlem için yetkiniz yok.';
  if (m.includes('network') || m.includes('fetch')) return 'Sunucuya ulaşılamadı. İnternet bağlantısını kontrol edin.';
  return message;
}
