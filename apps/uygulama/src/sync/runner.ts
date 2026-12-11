import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/store/session';
import { pendingCount, useStore } from '@/store/store';

import { syncNow } from './engine';

const INTERVAL_MS = 30_000;
const DEBOUNCE_MS = 2_000;

/** Oturum hazırken düzenli aralıkla, değişiklikten kısa süre sonra ve uygulama öne gelince eşitler. */
export function useSyncRunner() {
  const ready = useSession((s) => s.status === 'ready');

  useEffect(() => {
    if (!ready) return;
    void syncNow();
    const timer = setInterval(() => void syncNow(), INTERVAL_MS);
    const appState = AppState.addEventListener('change', (st) => {
      if (st === 'active') void syncNow();
    });
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.dirty !== prev.dirty && pendingCount(s) > 0) {
        clearTimeout(debounce);
        debounce = setTimeout(() => void syncNow(), DEBOUNCE_MS);
      }
    });
    return () => {
      clearInterval(timer);
      clearTimeout(debounce);
      appState.remove();
      unsub();
    };
  }, [ready]);
}
