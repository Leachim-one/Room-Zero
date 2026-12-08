import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';
import { useTheme } from '@/hooks/useTheme';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  testID,
}: ButtonProps) {
  const { tokens } = useTheme();

  const bgColor =
    variant === 'primary'
      ? tokens.accent
      : variant === 'secondary'
      ? tokens.bgElevated
      : variant === 'danger'
      ? tokens.dangerTint
      : 'transparent';

  const borderColor =
    variant === 'primary'
      ? tokens.accent
      : variant === 'secondary'
      ? tokens.borderSubtle
      : variant === 'danger'
      ? tokens.dangerBorder
      : 'transparent';

  const textColor =
    variant === 'primary'
      ? tokens.accentInk
      : variant === 'danger'
      ? tokens.dangerText
      : tokens.textPrimary;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: bgColor,
          borderColor,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[4],
    paddingVertical: SPACING[3],
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  label: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: '600',
  },
});
