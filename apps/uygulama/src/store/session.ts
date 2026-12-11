import { create } from 'zustand';

import { backend, type Branch, type Membership, type Role, type SessionUser } from '@/server';
import { useNotifications } from '@/store/notifications';
import { useStore } from '@/store/store';

/**
 * Oturum durumu.
 *  local      – sunucu ayarlı değil; giriş yok, veriler yalnızca bu cihazda
 *  loading    – oturum kontrol ediliyor
 *  signedOut  – giriş ekranı
 *  noCompany  – giriş yapılmış ama firmaya üye değil (firma kur / davet bekle)
 *  ready      – kullanıma hazır
 */
export type SessionStatus = 'local' | 'loading' | 'signedOut' | 'noCompany' | 'ready';

interface SessionState {
  status: SessionStatus;
  user: SessionUser | null;
  membership: Membership | null;
  branches: Branch[];
  error: string | null;
  init(): () => void;
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
}

export const useSession = create<SessionState>()((set, get) => ({
  status: backend ? 'loading' : 'local',
  user: null,
  membership: null,
  branches: [],
  error: null,

  init() {
    if (!backend) return () => {};
    // İlk çağrıda her zaman işlensin diye başlangıç değeri hiçbir kullanıcıyla eşleşmez.
    let lastUserId: string | null | undefined = undefined;
    let first = true;
    const handle = (user: SessionUser | null) => {
      if (!first && (user?.id ?? null) === lastUserId) return;
      first = false;
      lastUserId = user?.id ?? null;
      set({ user });
      if (!user) set({ status: 'signedOut', membership: null, branches: [] });
      else void get().refresh();
    };
    backend.getUser().then(handle, () => handle(null));
    return backend.onAuthChange(handle);
  },

  async refresh() {
    if (!backend) return;
    try {
      let membership = await backend.getMembership();
      if (!membership && (await backend.acceptInvitation())) {
        membership = await backend.getMembership();
      }
      if (!membership || !membership.active) {
        set({ status: 'noCompany', membership: null, branches: [], error: null });
        return;
      }
      const branches = await backend.listBranches();
      useStore.getState().updateSettings({ userName: membership.fullName });
      set({ status: 'ready', membership, branches, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
      // Çevrimdışıyken daha önce yüklenmiş üyelikle devam edilebilir.
      if (!get().membership) set({ status: 'noCompany' });
    }
  },

  async signOut() {
    if (!backend) return;
    await backend.signOut();
    useStore.getState().resetData();
    useNotifications.getState().clear();
    set({ status: 'signedOut', user: null, membership: null, branches: [] });
  },

  async deleteAccount() {
    if (!backend) return;
    await backend.deleteAccount();
    useStore.getState().resetData();
    useNotifications.getState().clear();
    set({ status: 'signedOut', user: null, membership: null, branches: [] });
  },
}));

// ---------------------------------------------------------------------------
// Yetkiler (arayüz için; asıl kontrol sunucudaki satır güvenliğindedir)
// ---------------------------------------------------------------------------

const hasAny = (roles: Role[] | undefined, wanted: Role[]) => (roles ?? []).some((r) => wanted.includes(r));

export interface Permissions {
  canReadCustomers: boolean;
  canWriteMeasurements: boolean;
  canManageTeam: boolean;
  canSeeConflicts: boolean;
  /** Ödeme (tahsilat) yazabilir mi: sahip, satış, muhasebe. */
  canWritePayments: boolean;
  /** Firmanın kullanım süresi bitti mi (bitince kayıtlar yalnızca görüntülenir). */
  accessExpired: boolean;
}

/** Kullanım süresi bitti mi? Bilinmiyorsa (eski sunucu, yerel mod) bitmemiş sayılır. */
export function isAccessExpired(m: Membership | null, now = Date.now()): boolean {
  return Boolean(m?.accessUntil && new Date(m.accessUntil).getTime() <= now);
}

export function permissionsOf(status: SessionStatus, m: Membership | null): Permissions {
  if (status === 'local') {
    return { canReadCustomers: true, canWriteMeasurements: true, canManageTeam: false, canSeeConflicts: false, canWritePayments: true, accessExpired: false };
  }
  return {
    canReadCustomers: hasAny(m?.roles, ['owner', 'sales', 'installer', 'accounting']),
    canWriteMeasurements: hasAny(m?.roles, ['owner', 'sales', 'installer']) && !isAccessExpired(m),
    canManageTeam: hasAny(m?.roles, ['owner']),
    canSeeConflicts: hasAny(m?.roles, ['owner', 'sales']),
    canWritePayments: hasAny(m?.roles, ['owner', 'sales', 'accounting']) && !isAccessExpired(m),
    accessExpired: isAccessExpired(m),
  };
}

export function usePermissions(): Permissions {
  const status = useSession((s) => s.status);
  const membership = useSession((s) => s.membership);
  return permissionsOf(status, membership);
}

/** Kullanıcının yeni müşteri açabileceği şubeler. */
export function useWritableBranches(): Branch[] {
  const membership = useSession((s) => s.membership);
  const branches = useSession((s) => s.branches);
  if (!membership) return [];
  if (membership.roles.includes('owner')) return branches;
  return branches.filter((b) => membership.branchIds.includes(b.id));
}
