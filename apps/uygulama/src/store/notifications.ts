import { create } from 'zustand';

import { backend, type AppNotification } from '@/server';

/**
 * Uygulama içi bildirimler (ör. "Ayşe Yılmaz siparişi kargoya verildi").
 * Sunucuda yazılır; eşitleme turlarında ve bildirimler ekranı açılınca yenilenir.
 */
interface NotificationState {
  items: AppNotification[];
  unread: number;
  refresh(): Promise<void>;
  markAllRead(): Promise<void>;
  clear(): void;
}

const LIMIT = 50;

export const useNotifications = create<NotificationState>()((set, get) => ({
  items: [],
  unread: 0,

  async refresh() {
    if (!backend) return;
    try {
      const items = await backend.listNotifications(LIMIT);
      set({ items, unread: items.filter((n) => !n.readAt).length });
    } catch {
      // Bildirim tablosu henüz kurulmamış olabilir; eşitlemeyi bozmasın.
    }
  },

  async markAllRead() {
    if (!backend || get().unread === 0) return;
    const now = new Date().toISOString();
    set((s) => ({ items: s.items.map((n) => (n.readAt ? n : { ...n, readAt: now })), unread: 0 }));
    try {
      await backend.markNotificationsRead();
    } catch {
      // Sonraki yenilemede tekrar denenir.
    }
  },

  clear() {
    set({ items: [], unread: 0 });
  },
}));
