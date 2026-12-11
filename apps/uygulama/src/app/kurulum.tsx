import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { DeleteAccount } from '@/components/delete-account';
import { Button, Card, Muted, Notice, SectionTitle, TextField } from '@/components/ui';
import { backend } from '@/server';
import { useSession } from '@/store/session';
import { colors, space } from '@/theme';

/** Giriş yapmış ama firmaya üye olmayan kullanıcı: firma kurar ya da davet bekler. */
export default function SetupScreen() {
  const user = useSession((s) => s.user);
  const refresh = useSession((s) => s.refresh);
  const signOut = useSession((s) => s.signOut);
  const [company, setCompany] = useState('');
  const [branch, setBranch] = useState('Merkez');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (!backend) return;
    setBusy(true);
    setError(null);
    try {
      await backend.createCompany(company, branch, fullName);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
      <Notice tone="info">
        {user?.email} ile giriş yaptınız. Bir firmaya davet edildiyseniz işletme sahibinden davetin bu e-postaya
        gönderildiğini teyit edin ve “Daveti kontrol et”e dokunun.
      </Notice>
      <Button variant="secondary" title="Daveti kontrol et" onPress={() => void refresh()} />

      <Card>
        <SectionTitle>Yeni firma kur</SectionTitle>
        <Muted>Firmayı kuran kişi “işletme sahibi” olur; ekibi ve şubeleri sonra ekleyebilir.</Muted>
        <TextField label="Firma adı" value={company} onChangeText={setCompany} testID="company-name" />
        <TextField label="İlk şube / mağaza adı" value={branch} onChangeText={setBranch} />
        <TextField label="Adınız soyadınız" value={fullName} onChangeText={setFullName} testID="full-name" />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button
          title={busy ? 'Kuruluyor…' : 'Firmayı kur'}
          disabled={busy || company.trim().length < 2 || fullName.trim().length < 2}
          onPress={create}
          testID="create-company"
        />
      </Card>

      <Button variant="ghost" title="Çıkış yap" onPress={() => void signOut()} />
      <DeleteAccount />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: space.lg, gap: space.lg },
});
