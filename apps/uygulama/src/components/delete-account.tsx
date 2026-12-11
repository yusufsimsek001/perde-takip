import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Muted, Notice, TextField } from '@/components/ui';
import { useSession } from '@/store/session';

const CONFIRM_WORD = 'SİL';

/**
 * "Hesabımı sil" bölümü. App Store ve Google Play, uygulamada açılan hesabın
 * uygulamanın içinden silinebilmesini şart koşar.
 */
export function DeleteAccount() {
  const membership = useSession((s) => s.membership);
  const deleteAccount = useSession((s) => s.deleteAccount);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwner = membership?.roles.includes('owner') ?? false;

  if (!open) {
    return <Button variant="ghost" title="Hesabımı sil" onPress={() => setOpen(true)} testID="delete-account" />;
  }

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      router.replace('/giris');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <>
      <Notice tone="danger">
        {isOwner
          ? 'Hesabınız kalıcı olarak silinir. Firmada sizden başka kimse yoksa firmanın tüm müşteri ve ölçü kayıtları da silinir; geri alınamaz.'
          : 'Hesabınız kalıcı olarak silinir ve firmaya giriş yapamazsınız. Aldığınız ölçüler firmada kalır.'}
      </Notice>
      <TextField
        label={`Onaylamak için ${CONFIRM_WORD} yazın`}
        value={word}
        autoCapitalize="characters"
        onChangeText={setWord}
        testID="delete-account-word"
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button
        variant="danger"
        title={busy ? 'Siliniyor…' : 'Hesabımı kalıcı olarak sil'}
        disabled={busy || word.trim().toLocaleUpperCase('tr-TR') !== CONFIRM_WORD}
        onPress={() => void run()}
        testID="delete-account-confirm"
      />
      <Button variant="ghost" title="Vazgeç" onPress={() => setOpen(false)} />
      <Muted>Sorun yaşarsanız gizlilik sayfasındaki adresten bize yazabilirsiniz.</Muted>
    </>
  );
}
