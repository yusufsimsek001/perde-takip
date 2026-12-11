import { addDays, formatDay, parseDay } from '@perde/core';
import { Text, View } from 'react-native';

import { Button, TextField } from '@/components/ui';
import { colors, space } from '@/theme';

/** Gün.ay.yıl tarih alanı; "Bugün" ve isteğe bağlı "+1 hafta" gibi hızlı düğmelerle. */
export function DayField({
  label,
  value,
  onChange,
  today,
  quick,
  testID,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  today: string;
  quick?: { label: string; days: number }[];
  testID?: string;
}) {
  const parsed = parseDay(value, today);
  return (
    <View style={{ gap: space.xs }}>
      <TextField
        label={label}
        placeholder="gün.ay.yıl"
        value={value}
        onChangeText={onChange}
        keyboardType="numbers-and-punctuation"
        testID={testID}
      />
      {!parsed.ok ? <Text style={{ color: colors.danger, fontSize: 13 }}>{parsed.error}</Text> : null}
      <View style={styles.wrap}>
        <Button small variant="secondary" title="Bugün" onPress={() => onChange(formatDay(today))} />
        {(quick ?? []).map((q) => (
          <Button
            key={q.label}
            small
            variant="secondary"
            title={q.label}
            onPress={() => onChange(formatDay(addDays(today, q.days)))}
          />
        ))}
        {value ? <Button small variant="ghost" title="Temizle" onPress={() => onChange('')} /> : null}
      </View>
    </View>
  );
}

const styles = { wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: space.sm } };
