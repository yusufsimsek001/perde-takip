import type { Row, SyncTable } from '@perde/core';

/**
 * Uygulamanın sunucudan beklediği her şey bu arayüzdedir.
 * Supabase yalnızca bu arayüzün bir uygulamasıdır (server/supabase.ts);
 * başka bir sağlayıcıya veya kendi sunucumuza geçerken yalnızca o dosya değişir.
 */

export type Role = 'owner' | 'sales' | 'installer' | 'accounting' | 'workshop';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'İşletme sahibi',
  sales: 'Satış',
  installer: 'Usta / montaj',
  accounting: 'Muhasebe',
  workshop: 'Atölye',
};

export interface SessionUser {
  id: string;
  email: string;
}

export interface Membership {
  userId: string;
  companyId: string;
  companyName: string;
  fullName: string;
  email: string | null;
  roles: Role[];
  branchIds: string[];
  active: boolean;
  /** Firmanın kullanım süresinin (deneme veya ödenmiş abonelik) bittiği an; bilinmiyorsa null. */
  accessUntil: string | null;
  /** Süre deneme süresi mi, ödenmiş abonelik mi. */
  onTrial: boolean;
}

export interface Branch {
  id: string;
  name: string;
}

export interface Invitation {
  id: string;
  email: string;
  fullName: string;
  roles: Role[];
  branchIds: string[];
  createdAt: string;
  acceptedAt: string | null;
}

export interface Conflict {
  id: string;
  tableName: SyncTable;
  recordId: string;
  serverRow: Row;
  clientRow: Row;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  /** Uygulamada açılacak ekran, ör. /tedarik/<id> */
  link: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface PushResult {
  applied: string[];
  conflicts: string[];
}

export interface Backend {
  /** Sağlayıcının adı (ayarlar ekranında gösterilir). */
  readonly name: string;

  getUser(): Promise<SessionUser | null>;
  onAuthChange(cb: (user: SessionUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  /** Kayıt; e-posta onayı gerekiyorsa needsConfirmation true döner. */
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>;
  signOut(): Promise<void>;
  /** Hesabı kalıcı olarak siler (sahipse ve firmada başka kimse yoksa firmanın verileriyle birlikte). */
  deleteAccount(): Promise<void>;

  /** Oturumdaki kullanıcının üyeliği; üye değilse null. */
  getMembership(): Promise<Membership | null>;
  createCompany(companyName: string, branchName: string, fullName: string): Promise<void>;
  /** E-postaya açık davet varsa kabul eder; firmaya katıldıysa true. */
  acceptInvitation(): Promise<boolean>;

  listBranches(): Promise<Branch[]>;
  addBranch(name: string): Promise<void>;
  listMembers(): Promise<Membership[]>;
  updateMember(userId: string, patch: { roles?: Role[]; branchIds?: string[]; active?: boolean }): Promise<void>;
  listInvitations(): Promise<Invitation[]>;
  invite(input: { email: string; fullName: string; roles: Role[]; branchIds: string[] }): Promise<void>;
  cancelInvitation(id: string): Promise<void>;

  push(table: SyncTable, rows: Row[]): Promise<PushResult>;
  /** updated_at >= since olan satırlar, eskiden yeniye; en fazla limit kadar. */
  pull(table: SyncTable, since: string | null, limit: number): Promise<Row[]>;

  /** Oturumdaki kullanıcının son bildirimleri, yeniden eskiye. */
  listNotifications(limit: number): Promise<AppNotification[]>;
  /** Okunmamış bildirimleri okundu işaretler. */
  markNotificationsRead(): Promise<void>;

  listConflicts(): Promise<Conflict[]>;
  resolveConflict(id: string): Promise<void>;
}
