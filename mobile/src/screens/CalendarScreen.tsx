import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { DEFAULT_TIMEZONE, getRosaryForDate, shiftDateKey } from '@room-zero/shared';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchCalendarSubscriptions,
  updateCalendarSubscriptions,
  type CalendarEventCategory,
} from '@/api/calendar.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { todayLocalDateKey } from '@/utils/time';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

const CATEGORIES: CalendarEventCategory[] = ['birthday', 'custom', 'catholic', 'appointment'];

export function CalendarScreen() {
  const { tokens } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const tz = user?.timezone || DEFAULT_TIMEZONE;
  const todayKey = todayLocalDateKey(tz);
  const horizonEnd = shiftDateKey(todayKey, 30);

  const [title, setTitle] = useState('');
  const [dateKey, setDateKey] = useState(todayKey);
  const [category, setCategory] = useState<CalendarEventCategory>('birthday');
  const [feedback, setFeedback] = useState<string | null>(null);

  const rosary = getRosaryForDate(todayKey);

  const eventsQuery = useQuery({
    queryKey: ['calendar', 'events', todayKey, horizonEnd],
    queryFn: () => fetchCalendarEvents(todayKey, horizonEnd),
  });

  const subsQuery = useQuery({
    queryKey: ['calendar', 'subscriptions'],
    queryFn: fetchCalendarSubscriptions,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())) {
        throw new Error('Enter a title and date as YYYY-MM-DD.');
      }
      const payload = {
        title: title.trim(),
        date: dateKey.trim(),
        category,
        allDay: category === 'birthday',
        recurrence: { freq: category === 'birthday' ? ('yearly' as const) : ('none' as const) },
      };
      const idem = makeIdempotencyKey('cal_event');
      try {
        await createCalendarEvent(payload, idem);
        return { queued: false };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/calendar/events',
            body: payload,
            label: `Calendar: ${payload.title}`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setTitle('');
      setFeedback(res.queued ? 'Event saved offline for sync.' : 'Event added.');
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'events'] });
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'Could not save event.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCalendarEvent(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'events'] });
    },
  });

  const subMutation = useMutation({
    mutationFn: updateCalendarSubscriptions,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'subscriptions'] });
    },
  });

  const events = eventsQuery.data?.events || [];
  const sub = subsQuery.data?.subscription || subsQuery.data || {};

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label={`${todayKey} (${tz})`} tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          Calendar, Birthdays & Rosary
        </Text>
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      {/* Prayer & Rosary of the Day */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Rosary of the Day</Text>
          <Badge label={`${rosary.setName} Mysteries`} tone="accent" />
        </View>
        {rosary.mysteries.map((decade) => (
          <Text key={decade} style={[styles.caption, { color: tokens.textSecondary }]}>
            {decade}
          </Text>
        ))}
      </Card>

      {/* Add Birthday or Custom Event */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Add Birthday or Event</Text>
        <View style={styles.rowGap}>
          {CATEGORIES.map((cat) => (
            <Button
              key={cat}
              label={cat}
              variant={category === cat ? 'primary' : 'secondary'}
              onPress={() => setCategory(cat)}
              style={styles.flexOne}
            />
          ))}
        </View>
        <Input
          testID="calendar-title-input"
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Chinedu Birthday"
        />
        <Input
          testID="calendar-date-input"
          label="Date (YYYY-MM-DD)"
          value={dateKey}
          onChangeText={setDateKey}
        />
        <Button
          testID="calendar-create-btn"
          label="Save Event"
          loading={createMutation.isPending}
          onPress={() => createMutation.mutate()}
        />
      </Card>

      {/* Upcoming Schedule & Birthdays */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          Next 30 Days ({events.length})
        </Text>
        {events.length === 0 ? (
          <Text style={[styles.caption, { color: tokens.textMuted }]}>No upcoming events found.</Text>
        ) : (
          events.slice(0, 12).map((ev, idx) => {
            const id = String(ev._id || ev.id || idx);
            return (
              <View
                key={id}
                style={[styles.eventRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
              >
                <View style={styles.flexOne}>
                  <Text style={[styles.eventTitle, { color: tokens.textPrimary }]}>{ev.title}</Text>
                  <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                    {ev.date} | {ev.category || 'custom'}
                  </Text>
                </View>
                {ev._id || ev.id ? (
                  <Button label="Remove" variant="ghost" onPress={() => deleteMutation.mutate(id)} />
                ) : null}
              </View>
            );
          })
        )}
      </Card>

      {/* Observance Subscriptions */}
      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Observance Feeds</Text>
        <View style={styles.rowBetween}>
          <Text style={[styles.caption, { color: tokens.textPrimary }]}>Catholic Major Feasts</Text>
          <Switch
            testID="calendar-catholic-switch"
            value={Boolean(sub.catholicMajorFeasts)}
            onValueChange={(v) => subMutation.mutate({ catholicMajorFeasts: v })}
          />
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.caption, { color: tokens.textPrimary }]}>Nigerian Public Holidays</Text>
          <Switch
            value={Boolean(sub.nigerianPublicHolidays)}
            onValueChange={(v) => subMutation.mutate({ nigerianPublicHolidays: v })}
          />
        </View>
      </Card>

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowGap: { flexDirection: 'row', gap: SPACING[1] },
  flexOne: { flex: 1 },
  eventRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
  eventTitle: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
});
