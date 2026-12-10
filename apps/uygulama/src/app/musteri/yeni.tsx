import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Choice, Muted, SectionTitle, TextField, Toggle } from '@/components/ui';
import { useSession, useWritableBranches } from '@/store/session';
import { useStore } from '@/store/store';
import { colors, space } from '@/theme';

export default function NewCustomerScreen() {
  const addCustomer = useStore((s) => s.addCustomer);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phone2, setPhone2] = useState('');
  const [note, setNote] = useState('');
  const [label, setLabel] = useState('Ev');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [kvkk, setKvkk] = useState(false);
  const local = useSession((s) => s.status === 'local');
  const branches = useWritableBranches();
  const [branchId, setBranchId] = useState<string | null>(branches.length === 1 ? branches[0]!.id : null);

  const canSave =
    name.trim().length > 1 && phone.replace(/\D/g, '').length >= 7 && (local || branchId !== null);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
      <Card>
        <SectionTitle>Müşteri</SectionTitle>
        <TextField label="Ad soyad *" value={name} onChangeText={setName} testID="customer-name" />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <TextField label="Telefon *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" testID="customer-phone" />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="2. telefon" value={phone2} onChangeText={setPhone2} keyboardType="phone-pad" />
          </View>
        </View>
        <TextField label="Not (ilgilendiği ürünler)" value={note} onChangeText={setNote} multiline />
      </Card>

      {!local && branches.length > 1 ? (
        <Card>
          <SectionTitle>Şube</SectionTitle>
          <Choice
            options={branches.map((b) => ({ value: b.id, label: b.name }))}
            value={branchId}
            onChange={setBranchId}
            testIDPrefix="branch"
          />
        </Card>
      ) : null}

      <Card>
        <SectionTitle>İlk adres</SectionTitle>
        <Muted>Başka adresler (yazlık vb.) müşteri kartından eklenebilir.</Muted>
        <TextField label="Etiket" value={label} onChangeText={setLabel} placeholder="Ev, yazlık, iş yeri" />
        <TextField label="Açık adres" value={address} onChangeText={setAddress} multiline testID="customer-address" />
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <TextField label="İlçe" value={district} onChangeText={setDistrict} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="İl" value={city} onChangeText={setCity} />
          </View>
        </View>
      </Card>

      <Card>
        <Toggle
          label="Müşteriye KVKK aydınlatma metni okundu, kişisel verilerinin işlenmesine onay verdi."
          value={kvkk}
          onChange={setKvkk}
        />
      </Card>

      <Button
        title="Kaydet"
        disabled={!canSave}
        testID="save-customer"
        onPress={() => {
          const id = addCustomer({
            branchId: branchId ?? undefined,
            name,
            phones: [phone, phone2],
            note,
            kvkkConsent: kvkk,
            address: { label, text: address, city, district },
          });
          router.replace(`/musteri/${id}`);
        }}
      />
      {!canSave ? <Muted>Ad soyad, telefon{local ? '' : ' ve şube'} zorunludur.</Muted> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.lg },
  row: { flexDirection: 'row', gap: space.md },
});
