import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Muted, Notice, SectionTitle, TextField, Toggle } from '@/components/ui';
import { ROLE_LABELS, backend, type Branch, type Invitation, type Membership, type Role } from '@/server';
import { useSession } from '@/store/session';
import { colors, radius, space } from '@/theme';

const ALL_ROLES = Object.keys(ROLE_LABELS) as Role[];

/** İşletme sahibi: şubeler, kullanıcılar ve davetler. */
export default function TeamScreen() {
  const me = useSession((s) => s.membership);
  const refreshSession = useSession((s) => s.refresh);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      const [b, m, i] = await Promise.all([backend.listBranches(), backend.listMembers(), backend.listInvitations()]);
      setBranches(b);
      setMembers(m);
      setInvitations(i);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // Ekran açılınca sunucudan listeleri getir.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
      await load();
      await refreshSession();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!backend || !me?.roles.includes('owner')) {
    return (
      <View style={styles.inner}>
        <Muted>Bu ekranı yalnızca işletme sahibi kullanabilir.</Muted>
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <BranchesCard branches={branches} onAdd={(name) => run(() => backend!.addBranch(name))} />

      <InviteCard branches={branches} onInvite={(input) => run(() => backend!.invite(input))} />

      {invitations.length > 0 ? (
        <Card>
          <SectionTitle>Bekleyen davetler</SectionTitle>
          {invitations.map((inv) => (
            <View key={inv.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{inv.fullName}</Text>
                <Muted>
                  {inv.email} · {inv.roles.map((r) => ROLE_LABELS[r]).join(', ')}
                </Muted>
              </View>
              <Button small variant="danger" title="İptal" onPress={() => run(() => backend!.cancelInvitation(inv.id))} />
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Kullanıcılar ({members.length})</SectionTitle>
        {members.map((m) => (
          <MemberRow
            key={m.userId}
            member={m}
            branches={branches}
            isMe={m.userId === me.userId}
            onChange={(patch) => run(() => backend!.updateMember(m.userId, patch))}
          />
        ))}
      </Card>
    </ScrollView>
  );
}

function BranchesCard({ branches, onAdd }: { branches: Branch[]; onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Card>
      <SectionTitle>Şubeler / mağazalar</SectionTitle>
      {branches.map((b) => (
        <Text key={b.id} style={styles.name}>
          • {b.name}
        </Text>
      ))}
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1 }}>
          <TextField placeholder="Yeni şube adı" value={name} onChangeText={setName} />
        </View>
        <Button
          small
          title="Şube ekle"
          disabled={!name.trim()}
          onPress={() => {
            onAdd(name.trim());
            setName('');
          }}
        />
      </View>
    </Card>
  );
}

function InviteCard({
  branches,
  onInvite,
}: {
  branches: Branch[];
  onInvite: (input: { email: string; fullName: string; roles: Role[]; branchIds: string[] }) => void;
}) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [roles, setRoles] = useState<Role[]>(['installer']);
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const allBranchRoles = roles.includes('owner') || roles.includes('accounting');
  const valid = /\S+@\S+\.\S+/.test(email) && fullName.trim().length > 1 && roles.length > 0 && (allBranchRoles || branchIds.length > 0 || roles.every((r) => r === 'workshop'));

  return (
    <Card>
      <SectionTitle>Kullanıcı davet et</SectionTitle>
      <Muted>
        Davet edilen kişi uygulamada bu e-posta adresiyle “Yeni hesap” açınca firmaya otomatik katılır.
      </Muted>
      <TextField label="Ad soyad" value={fullName} onChangeText={setFullName} testID="invite-name" />
      <TextField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        testID="invite-email"
      />
      <Muted>Roller (birden fazla seçilebilir)</Muted>
      <RolePicker value={roles} onChange={setRoles} />
      {allBranchRoles ? (
        <Muted>Sahip ve muhasebe tüm şubeleri görür.</Muted>
      ) : (
        <>
          <Muted>Çalışacağı şubeler</Muted>
          <BranchPicker branches={branches} value={branchIds} onChange={setBranchIds} />
        </>
      )}
      <Button
        title="Davet et"
        disabled={!valid}
        testID="invite"
        onPress={() => {
          onInvite({ email, fullName, roles, branchIds });
          setEmail('');
          setFullName('');
        }}
      />
    </Card>
  );
}

function MemberRow({
  member: m,
  branches,
  isMe,
  onChange,
}: {
  member: Membership;
  branches: Branch[];
  isMe: boolean;
  onChange: (patch: { roles?: Role[]; branchIds?: string[]; active?: boolean }) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.member}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, !m.active && { color: colors.textMuted }]}>
            {m.fullName}
            {isMe ? ' (siz)' : ''}
            {!m.active ? ' – pasif' : ''}
          </Text>
          <Muted>
            {m.email ?? ''} · {m.roles.map((r) => ROLE_LABELS[r]).join(', ')}
          </Muted>
        </View>
        {!isMe ? <Button small variant="secondary" title={open ? 'Kapat' : 'Düzenle'} onPress={() => setOpen(!open)} /> : null}
      </View>
      {open ? (
        <View style={{ gap: space.sm }}>
          <RolePicker value={m.roles} onChange={(roles) => roles.length > 0 && onChange({ roles })} />
          <BranchPicker branches={branches} value={m.branchIds} onChange={(branchIds) => onChange({ branchIds })} />
          <Toggle label="Aktif (kapatılırsa giriş yapsa da hiçbir veri göremez)" value={m.active} onChange={(active) => onChange({ active })} />
        </View>
      ) : null}
    </View>
  );
}

function RolePicker({ value, onChange }: { value: Role[]; onChange: (v: Role[]) => void }) {
  return (
    <View style={styles.wrap}>
      {ALL_ROLES.map((r) => (
        <Toggle
          key={r}
          label={ROLE_LABELS[r]}
          value={value.includes(r)}
          onChange={(on) => onChange(on ? [...value, r] : value.filter((x) => x !== r))}
        />
      ))}
    </View>
  );
}

function BranchPicker({ branches, value, onChange }: { branches: Branch[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <View style={styles.wrap}>
      {branches.map((b) => (
        <Toggle
          key={b.id}
          label={b.name}
          value={value.includes(b.id)}
          onChange={(on) => onChange(on ? [...value, b.id] : value.filter((x) => x !== b.id))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 820, alignSelf: 'center', padding: space.lg, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  member: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, gap: space.sm },
});
