import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function OfflineBanner() {
  const count = useOfflineQueueStore((s) => s.items.length);
  const { tokens } = useTheme();
  if (count === 0) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: tokens.warningTint,
          borderColor: tokens.warningBorder,
        },
      ]}
    >
      <Text style={[styles.text, { color: tokens.warningText }]}>
        Pending offline sync: {count} item{count === 1 ? '' : 's'} queued
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
  },
  text: {
    fontSize: TYPOGRAPHY.secondary,
    fontWeight: '600',
  },
});
