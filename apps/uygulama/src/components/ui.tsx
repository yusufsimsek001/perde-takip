import { formatCm, parseCm, type WindowStatus } from '@perde/core';
import { forwardRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { TOUCH, colors, radius, space } from '@/theme';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<any> }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  small,
  style,
  testID,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && { opacity: 0.8 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

const buttonVariants: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, fg: colors.primaryText, border: colors.primary },
  secondary: { bg: colors.surface, fg: colors.primary, border: colors.border },
  ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
  danger: { bg: colors.surface, fg: colors.danger, border: colors.dangerSoft },
};

/** Seçenek düğmeleri: az yazı, çok seçim. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  testIDPrefix?: string;
}) {
  return (
    <View style={styles.choiceRow}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.choice, selected && styles.choiceSelected]}
          >
            <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.toggle}
    >
      <View style={[styles.checkbox, value && styles.checkboxOn]}>
        {value ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
      <Text style={styles.toggleLabel}>{label}</Text>
    </Pressable>
  );
}

export function TextField({
  label,
  style,
  multiline,
  ...props
}: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={[styles.input, multiline && { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }, style]}
        {...props}
      />
    </View>
  );
}

/**
 * Yalnızca cm kabul eden sayı alanı. "262,5" ve "262.5" geçerlidir.
 * Geçerli her değer anında kaydedilir; geçersizse uyarı gösterilir ve kaydedilmez.
 */
export const CmInput = forwardRef<
  TextInputInstance,
  {
    value: number | null;
    onChange: (v: number | null) => void;
    letter?: string;
    label: string;
    hint?: string;
    active?: boolean;
    missing?: boolean;
    warn?: boolean;
    onFocus?: () => void;
    footer?: ReactNode;
    testID?: string;
    compact?: boolean;
  }
>(function CmInput(
  { value, onChange, letter, label, hint, active, missing, warn, onFocus, footer, testID, compact },
  ref,
) {
  const [text, setText] = useState(formatCm(value));
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);


  return (
    <View style={[styles.cmWrap, compact && { flex: 1, minWidth: 110 }]}>
      <View style={styles.cmLabelRow}>
        {letter ? (
          <View style={[styles.letter, active && styles.letterActive]}>
            <Text style={[styles.letterText, active && { color: colors.primaryText }]}>{letter}</Text>
          </View>
        ) : null}
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View
        style={[
          styles.cmBox,
          active && styles.cmBoxActive,
          missing && !active && styles.cmBoxMissing,
          warn && styles.cmBoxWarn,
          error && styles.cmBoxError,
        ]}
      >
        <TextInput
          ref={ref}
          testID={testID}
          value={focused ? text : formatCm(value)}
          inputMode="decimal"
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={colors.textMuted}
          selectTextOnFocus
          onFocus={() => {
            setText(formatCm(value));
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            setError(null);
          }}
          onChangeText={(t) => {
            setText(t);
            const r = parseCm(t);
            if (r.ok) {
              setError(null);
              if (r.value !== value) onChange(r.value);
            } else {
              setError(r.error);
            }
          }}
          style={styles.cmInput}
        />
        <Text style={styles.cmUnit}>cm</Text>
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : hint && active ? (
        <Text style={styles.hintText}>{hint}</Text>
      ) : null}
      {footer}
    </View>
  );
});

export function StatusBadge({ status }: { status: WindowStatus }) {
  const map = {
    complete: { label: 'Tamam', bg: colors.okSoft, fg: colors.ok },
    incomplete: { label: 'Eksik', bg: colors.warnSoft, fg: colors.warn },
    empty: { label: 'Boş', bg: colors.surfaceMuted, fg: colors.textMuted },
  }[status];
  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      <Text style={[styles.badgeText, { color: map.fg }]}>{map.label}</Text>
    </View>
  );
}

export function Notice({ tone, children }: { tone: 'warn' | 'info' | 'danger'; children: ReactNode }) {
  const map = {
    warn: { bg: colors.warnSoft, fg: colors.warn },
    info: { bg: colors.primarySoft, fg: colors.primary },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: map.bg }]}>
      <Text style={{ color: map.fg, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { color: colors.textMuted, fontSize: 14 },
  button: {
    minHeight: TOUCH,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: 38, paddingHorizontal: space.md },
  buttonText: { fontSize: 16, fontWeight: '600' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  choiceSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceText: { fontSize: 15, color: colors.text },
  choiceTextSelected: { color: colors.primaryText, fontWeight: '600' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: colors.primaryText, fontWeight: '800' },
  toggleLabel: { fontSize: 15, color: colors.text, flexShrink: 1 },
  label: { fontSize: 14, color: colors.textMuted, fontWeight: '500', flexShrink: 1 },
  input: {
    minHeight: TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  cmWrap: { gap: space.xs },
  cmLabelRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  letter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterActive: { backgroundColor: colors.accent },
  letterText: { fontSize: 13, fontWeight: '800', color: colors.text },
  cmBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    minHeight: TOUCH + 4,
  },
  cmBoxActive: { borderColor: colors.accent, borderWidth: 2.5 },
  cmBoxMissing: { borderStyle: 'dashed', borderColor: colors.warn },
  cmBoxWarn: { backgroundColor: colors.warnSoft },
  cmBoxError: { borderColor: colors.danger },
  cmInput: { flex: 1, fontSize: 22, fontWeight: '600', color: colors.text, paddingVertical: 8, minWidth: 40 },
  cmUnit: { fontSize: 15, color: colors.textMuted, marginLeft: space.xs },
  errorText: { color: colors.danger, fontSize: 13 },
  hintText: { color: colors.textMuted, fontSize: 13 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  notice: { borderRadius: radius.md, padding: space.md },
});
