import { formatCm, parseCm } from '@perde/core';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Card, Muted, SectionTitle, TextField } from '@/components/ui';
import { useStore } from '@/store/store';
import { colors, space } from '@/theme';

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const [threshold, setThreshold] = useState(formatCm(settings.measurement.skewThresholdCm));
  const [deduction, setDeduction] = useState(formatCm(settings.measurement.openingPanelDeductionCm));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.inner}>
      <Card>
        <SectionTitle>Bu cihazı kullanan</SectionTitle>
        <TextField
          label="Ölçüyü alan kişinin adı"
          value={settings.userName}
          testID="user-name"
          onChangeText={(t) => update({ userName: t })}
        />
        <Muted>Giriş sistemi eklenince bu bilgi kullanıcı hesabından gelecek.</Muted>
      </Card>
      <Card>
        <SectionTitle>Ölçü kuralları</SectionTitle>
        <TextField
          label="Yamuk duvar uyarı eşiği (sol/sağ yükseklik farkı, cm)"
          value={threshold}
          inputMode="decimal"
          keyboardType="decimal-pad"
          onChangeText={(t) => {
            setThreshold(t);
            const r = parseCm(t);
            if (r.ok && r.value !== null) update({ measurement: { ...settings.measurement, skewThresholdCm: r.value } });
          }}
        />
        <TextField
          label="Cam balkon açılış penceresi düşümü (cm)"
          value={deduction}
          inputMode="decimal"
          keyboardType="decimal-pad"
          onChangeText={(t) => {
            setDeduction(t);
            const r = parseCm(t);
            if (r.ok && r.value !== null)
              update({ measurement: { ...settings.measurement, openingPanelDeductionCm: r.value } });
          }}
        />
        <Muted>
          Varsayılan pile oranları: tül {formatCm(settings.measurement.defaultPleatRatios.tul ?? null)}, fon{' '}
          {formatCm(settings.measurement.defaultPleatRatios.fon ?? null)}, güneşlik{' '}
          {formatCm(settings.measurement.defaultPleatRatios.gunesik ?? null)}. Her katmanda değiştirilebilir.
        </Muted>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: space.lg, gap: space.lg },
});
