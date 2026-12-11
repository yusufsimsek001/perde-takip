import { formatNumber, parseDecimal } from '@perde/core';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { TextField } from '@/components/ui';
import { colors } from '@/theme';

/**
 * Türkçe yazımla ondalık sayı alanı ("1.250,50"). Geçerli her değer anında kaydedilir;
 * geçersizse uyarı gösterilir ve kaydedilmez.
 */
export function NumberField({
  label,
  value,
  onCommit,
  placeholder,
  editable = true,
  allowZero,
  testID,
  grow,
}: {
  label: string;
  value: number | null;
  onCommit: (v: number | null) => void;
  placeholder?: string;
  editable?: boolean;
  allowZero?: boolean;
  testID?: string;
  /** Yan yana dizilen alanlarda eşit genişlik. */
  grow?: boolean;
}) {
  const [text, setText] = useState(formatNumber(value));
  const [error, setError] = useState<string | null>(null);
  const focused = useRef(false);

  // Dışarıdan değişirse (eşitleme, hızlı düğme) ve kullanıcı yazmıyorsa alanı güncelle.
  useEffect(() => {
    if (!focused.current) setText(formatNumber(value));
  }, [value]);

  return (
    <View style={[{ gap: 2 }, grow && { flexGrow: 1, flexBasis: 120 }]}>
      <TextField
        label={label}
        value={text}
        placeholder={placeholder}
        editable={editable}
        keyboardType="decimal-pad"
        testID={testID}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          if (!error) setText(formatNumber(value));
        }}
        onChangeText={(t) => {
          setText(t);
          const r = parseDecimal(t, { allowZero });
          if (r.ok) {
            setError(null);
            onCommit(r.value);
          } else setError(r.error);
        }}
      />
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

