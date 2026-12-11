import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Choice, Muted, Notice, TextField } from '@/components/ui';
import { backend } from '@/server';
import { colors, space } from '@/theme';

type Mode = 'signIn' | 'signUp';

export default function SignInScreen() {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    if (!backend) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'signIn') {
        await backend.signIn(email, password);
      } else {
        const { needsConfirmation } = await backend.signUp(email, password);
        if (needsConfirmation) {
          setInfo('Kayıt alındı. E-postanıza gelen onay bağlantısına tıklayın, sonra buradan giriş yapın.');
          setMode('signIn');
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 6;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <View style={{ gap: space.xs }}>
          <Text style={styles.brand}>Perde Defteri</Text>
          <Muted>Ölçü, sipariş ve montaj takibi</Muted>
        </View>
        <Card>
          <Choice
            options={[
              { value: 'signIn', label: 'Giriş yap' },
              { value: 'signUp', label: 'Yeni hesap' },
            ]}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            testIDPrefix="mode"
          />
          <TextField
            label="E-posta"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            testID="email"
          />
          <TextField
            label="Şifre"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            testID="password"
            onSubmitEditing={() => valid && !busy && submit()}
          />
          {mode === 'signUp' ? (
            <Muted>
              Firmanızı kuracaksanız hesap açtıktan sonra firma adını gireceksiniz. Bir firmaya davet edildiyseniz
              davetteki e-posta adresiyle hesap açın; firmaya otomatik katılırsınız.
            </Muted>
          ) : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {info ? <Notice tone="info">{info}</Notice> : null}
          <Button
            title={busy ? 'Bekleyin…' : mode === 'signIn' ? 'Giriş yap' : 'Hesap aç'}
            disabled={!valid || busy}
            onPress={submit}
            testID="submit"
          />
        </Card>
        <Button variant="ghost" small title="Gizlilik politikası" onPress={() => router.push('/gizlilik')} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  inner: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 460, alignSelf: 'center', padding: space.lg, gap: space.lg },
  brand: { fontSize: 30, fontWeight: '800', color: colors.primary },
});
