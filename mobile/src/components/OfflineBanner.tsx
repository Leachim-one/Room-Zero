import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSyncStore } from '@/state/syncStore';
import { flushOfflineQueueNow } from '@/sync/syncEngine';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function OfflineBanner() {
  const queryClient = useQueryClient();
  const count = useOfflineQueueStore((s) => s.items.length);
  const flushing = useOfflineQueueStore((s) => s.flushing);
  const conflictNotice = useSyncStore((s) => s.conflictNotice);
  const setConflictNotice = useSyncStore((s) => s.setConflictNotice);
  const { tokens } = useTheme();

  if (count === 0 && !conflictNotice) return null;

  return (
    <View style={styles.stack}>
      {count > 0 ? (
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
          <Pressable
            testID="offline-sync-now-btn"
            disabled={flushing}
            onPress={() => void flushOfflineQueueNow(queryClient, { ignoreBackoff: true })}
            style={[
              styles.actionPill,
              {
                backgroundColor: tokens.bgSurface,
                borderColor: tokens.warningBorder,
              },
            ]}
          >
            <Text style={[styles.actionText, { color: tokens.warningText }]}>
              {flushing ? 'Syncing...' : 'Sync Now'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {conflictNotice ? (
        <View
          testID="sync-conflict-banner"
          style={[
            styles.banner,
            {
              backgroundColor: tokens.dangerTint,
              borderColor: tokens.dangerBorder,
            },
          ]}
        >
          <Text style={[styles.text, { color: tokens.dangerText }]}>{conflictNotice}</Text>
          <Pressable
            testID="sync-conflict-dismiss-btn"
            onPress={() => setConflictNotice(null)}
            style={[
              styles.actionPill,
              {
                backgroundColor: tokens.bgSurface,
                borderColor: tokens.dangerBorder,
              },
            ]}
          >
            <Text style={[styles.actionText, { color: tokens.dangerText }]}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: SPACING[2],
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
  },
  text: {
    flex: 1,
    fontSize: TYPOGRAPHY.secondary,
    fontWeight: '600',
  },
  actionPill: {
    minHeight: 34,
    paddingHorizontal: SPACING[3],
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontSize: TYPOGRAPHY.caption,
    fontWeight: '700',
  },
});
