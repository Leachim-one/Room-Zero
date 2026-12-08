import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';
import { useTheme } from '@/hooks/useTheme';

type BadgeTone = 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { tokens } = useTheme();
  const map: Record<BadgeTone, { bg: string; border: string; fg: string }> = {
    accent: { bg: tokens.accentTint, border: tokens.accentBorder, fg: tokens.accentText },
    success: { bg: tokens.successTint, border: tokens.successBorder, fg: tokens.successText },
    warning: { bg: tokens.warningTint, border: tokens.warningBorder, fg: tokens.warningText },
    danger: { bg: tokens.dangerTint, border: tokens.dangerBorder, fg: tokens.dangerText },
    info: { bg: tokens.infoTint, border: tokens.infoBorder, fg: tokens.infoText },
    neutral: { bg: tokens.bgInset, border: tokens.borderSubtle, fg: tokens.textSecondary },
  };
  const colors = map[tone];
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
        },
      ]}
    >
      <Text style={[styles.text, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: RADII.full,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[1],
  },
  text: {
    fontSize: TYPOGRAPHY.caption,
    fontWeight: '600',
  },
});
