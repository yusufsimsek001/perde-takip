import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/store/session';
import { pendingCount, useStore } from '@/store/store';
import { syncNow, useSyncStatus } from '@/sync/engine';
import { colors, radius } from '@/theme';

/** "Eşitlendi 16:55", "3 kayıt gönderilecek", "Çevrimdışı" gibi kısa durum. Dokununca hemen eşitler. */
export function SyncBadge() {
  const status = useSession((s) => s.status);
  const pending = useStore(pendingCount);
  const { phase, lastSyncAt, error } = useSyncStatus();

  if (status === 'local') {
    return (
      <View style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
        <Text style={[styles.text, { color: colors.textMuted }]}>Yalnızca bu cihazda</Text>
      </View>
    );
  }

  let label: string;
  let tone: { bg: string; fg: string };
  if (phase === 'syncing') {
    label = 'Eşitleniyor…';
    tone = { bg: colors.primarySoft, fg: colors.primary };
  } else if (phase === 'offline') {
    label = pending > 0 ? `Çevrimdışı · ${pending} kayıt bekliyor` : 'Çevrimdışı';
    tone = { bg: colors.warnSoft, fg: colors.warn };
  } else if (phase === 'error') {
    label = `Eşitleme hatası${pending > 0 ? ` · ${pending} kayıt bekliyor` : ''}`;
    tone = { bg: colors.dangerSoft, fg: colors.danger };
  } else if (pending > 0) {
    label = `${pending} kayıt gönderilecek`;
    tone = { bg: colors.warnSoft, fg: colors.warn };
  } else {
    label = lastSyncAt ? `Eşitlendi ${new Date(lastSyncAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : 'Eşitlendi';
    tone = { bg: colors.okSoft, fg: colors.ok };
  }

  return (
    <Pressable
      onPress={() => void syncNow()}
      accessibilityRole="button"
      accessibilityHint={error ?? undefined}
      style={[styles.pill, { backgroundColor: tone.bg }]}
    >
      <Text style={[styles.text, { color: tone.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.lg, alignSelf: 'flex-start' },
  text: { fontSize: 13, fontWeight: '700' },
});
