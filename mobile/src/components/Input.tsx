import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';
import { useTheme } from '@/hooks/useTheme';

interface InputProps extends TextInputProps {
  label?: string;
  errorText?: string;
}

export function Input({ label, errorText, style, ...rest }: InputProps) {
  const { tokens } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={tokens.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: tokens.bgInset,
            borderColor: errorText ? tokens.dangerBorder : tokens.borderSubtle,
            color: tokens.textPrimary,
          },
          style,
        ]}
        {...rest}
      />
      {errorText ? (
        <Text style={[styles.error, { color: tokens.dangerText }]}>{errorText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING[1],
  },
  label: {
    fontSize: TYPOGRAPHY.secondary,
    fontWeight: '600',
  },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    fontSize: TYPOGRAPHY.body,
  },
  error: {
    fontSize: TYPOGRAPHY.caption,
  },
});
