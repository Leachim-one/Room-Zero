import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_CHANNEL_PREFS,
  PUSH_TYPE_KEYS,
  type NotificationChannelMode,
  type PushTypeKey,
} from '@room-zero/shared';
import {
  getNotificationPreferences,
  listRegisteredDevices,
  sendTestPush,
  updateNotificationPreferences,
} from '@/api/devices.api';
import { fetchTelegramStatus, sendTestTelegram } from '@/api/telegram.api';
import { fetchNotificationSchedule } from '@/api/sync.api';
import { registerForAndroidPushToken, syncLocalBackupAlarms } from '@/native/notifications';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

const CHANNEL_OPTIONS: NotificationChannelMode[] = ['telegram', 'push', 'both'];

const TYPE_LABELS: Record<PushTypeKey, string> = {
  training: 'Body Forge & Training',
  calendar: 'Calendar Events',
  prayer: 'Prayer & Rosary',
  birthdays: 'Birthdays',
  motivation: 'Motivation & Why',
  chess: 'Chess Habit',
  treasury: 'Treasury Summary',
  languages: 'Languages',
  csTrack: 'CS Track Quota',
};

export function NotificationsSettingsScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const prefsQuery = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: getNotificationPreferences,
  });

  const devicesQuery = useQuery({
    queryKey: ['notifications', 'devices'],
    queryFn: listRegisteredDevices,
  });

  const telegramQuery = useQuery({
    queryKey: ['notifications', 'telegram'],
    queryFn: fetchTelegramStatus,
  });

  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('06:30');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (prefsQuery.data) {
      setQuietStart(prefsQuery.data.quietHoursStart || '22:00');
      setQuietEnd(prefsQuery.data.quietHoursEnd || '06:30');
    }
  }, [prefsQuery.data]);

  const updateMutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: (updated) => {
      queryClient.setQueryData(['notifications', 'preferences'], updated);
      setFeedback('Notification preferences saved.');
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'Failed to save preferences.');
    },
  });

  const testPushMutation = useMutation({
    mutationFn: () => sendTestPush('training'),
    onSuccess: () => setFeedback('Test push notification dispatched.'),
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Test push failed.'),
  });

  const testTelegramMutation = useMutation({
    mutationFn: () => sendTestTelegram(),
    onSuccess: () => setFeedback('Test Telegram message sent.'),
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Telegram test failed.'),
  });

  const registerDeviceMutation = useMutation({
    mutationFn: () => registerForAndroidPushToken(),
    onSuccess: (res) => {
      if (res.pushToken) {
        setFeedback('Android phone registered for pop-up notifications.');
        void queryClient.invalidateQueries({ queryKey: ['notifications', 'devices'] });
      } else {
        setFeedback(res.error || 'Unable to register Android push token.');
      }
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Device registration failed.'),
  });

  const syncBackupAlarmsMutation = useMutation({
    mutationFn: async () => {
      const sched = await fetchNotificationSchedule(3);
      return syncLocalBackupAlarms(sched);
    },
    onSuccess: (res) => {
      setFeedback(`Synced ${res.scheduled} local backup alarms (${res.skippedQuiet} skipped for quiet hours).`);
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Backup alarm sync failed.'),
  });

  const mobilePushEnabled = prefsQuery.data?.mobilePushEnabled !== false;
  const perType = prefsQuery.data?.perTypeChannel || DEFAULT_CHANNEL_PREFS;
  const devices = devicesQuery.data?.devices || [];
  const tg = telegramQuery.data;

  const handleSelectChannel = (key: PushTypeKey, mode: NotificationChannelMode) => {
    updateMutation.mutate({
      perTypeChannel: {
        ...DEFAULT_CHANNEL_PREFS,
        ...perType,
        [key]: mode,
      },
    });
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="Server Owned Schedules (UTC+1)" tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Notifications & Push</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Choose whether each reminder uses Telegram, Android Pop-up Push, or Both.
        </Text>
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.feedback, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      <Card>
        <View style={styles.toggleRow}>
          <View style={styles.flexOne}>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Android Push Alerts</Text>
            <Text style={[styles.caption, { color: tokens.textSecondary }]}>
              Master switch for pop-up notifications from Room Zero
            </Text>
          </View>
          <Switch
            testID="master-push-switch"
            value={mobilePushEnabled}
            onValueChange={(enabled) => updateMutation.mutate({ mobilePushEnabled: enabled })}
          />
        </View>
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Channel Per Reminder Type</Text>
        {PUSH_TYPE_KEYS.map((key) => {
          const activeMode = perType[key] || DEFAULT_CHANNEL_PREFS[key];
          return (
            <View key={key} style={styles.typeBlock}>
              <Text style={[styles.typeLabel, { color: tokens.textPrimary }]}>
                {TYPE_LABELS[key] || key}
              </Text>
              <View style={styles.modeRow}>
                {CHANNEL_OPTIONS.map((mode) => {
                  const selected = activeMode === mode;
                  return (
                    <Pressable
                      key={mode}
                      testID={`channel-${key}-${mode}`}
                      onPress={() => handleSelectChannel(key, mode)}
                      style={[
                        styles.modeBtn,
                        {
                          backgroundColor: selected ? tokens.accentTint : tokens.bgInset,
                          borderColor: selected ? tokens.accent : tokens.borderSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.modeText,
                          { color: selected ? tokens.accentText : tokens.textSecondary },
                        ]}
                      >
                        {mode.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Quiet Hours (Africa/Porto-Novo)</Text>
        <View style={styles.modeRow}>
          <View style={styles.flexOne}>
            <Input label="Start (HH:MM)" value={quietStart} onChangeText={setQuietStart} />
          </View>
          <View style={styles.flexOne}>
            <Input label="End (HH:MM)" value={quietEnd} onChangeText={setQuietEnd} />
          </View>
        </View>
        <Button
          testID="save-quiet-hours-button"
          label="Save Quiet Hours"
          variant="secondary"
          loading={updateMutation.isPending}
          onPress={() =>
            updateMutation.mutate({
              quietHoursStart: quietStart.trim(),
              quietHoursEnd: quietEnd.trim(),
            })
          }
        />
      </Card>

      <Card>
        <View style={styles.toggleRow}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Telegram Link Status</Text>
          <Badge
            label={tg?.chatLinked ? 'Linked' : 'Not Linked'}
            tone={tg?.chatLinked ? 'success' : 'warning'}
          />
        </View>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Bot: {tg?.botUsername ? `@${tg.botUsername}` : 'Configured on server'} | Chat ID:{' '}
          {tg?.chatId || 'None'}
        </Text>
        <View style={styles.modeRow}>
          <Button
            testID="test-telegram-button"
            label="Test Telegram"
            variant="secondary"
            loading={testTelegramMutation.isPending}
            onPress={() => testTelegramMutation.mutate()}
            style={styles.flexOne}
          />
          <Button
            testID="test-push-button"
            label="Test Android Push"
            loading={testPushMutation.isPending}
            onPress={() => testPushMutation.mutate()}
            style={styles.flexOne}
          />
        </View>
        <Text style={[styles.caption, { color: tokens.textMuted }]}>
          Registered Android devices: {devices.filter((d) => d.status === 'active').length} active
        </Text>
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          Phone Registration & Backup Alarms
        </Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Register this Android phone for push alerts and mirror the next 48 hours of reminders locally.
        </Text>
        <Button
          testID="register-push-device-btn"
          label="Register This Phone"
          variant="secondary"
          loading={registerDeviceMutation.isPending}
          onPress={() => registerDeviceMutation.mutate()}
        />
        <Button
          testID="sync-backup-alarms-btn"
          label="Sync 48h Backup Alarms"
          variant="secondary"
          loading={syncBackupAlarmsMutation.isPending}
          onPress={() => syncBackupAlarmsMutation.mutate()}
        />
        <Button
          testID="open-reliability-guide-btn"
          label="Battery & Reliability Guide"
          variant="secondary"
          onPress={() => router.push('/settings/reliability')}
        />
      </Card>

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  caption: { fontSize: TYPOGRAPHY.caption },
  feedback: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  flexOne: { flex: 1 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[3],
  },
  typeBlock: { gap: SPACING[1] },
  typeLabel: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  modeRow: { flexDirection: 'row', gap: SPACING[2] },
  modeBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeText: { fontSize: TYPOGRAPHY.caption, fontWeight: '700' },
});
