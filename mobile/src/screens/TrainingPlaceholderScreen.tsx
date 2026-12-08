import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { OPENFREEMAP_STYLE_URL, OSM_ATTRIBUTION } from '@room-zero/shared';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function TrainingPlaceholderScreen() {
  const { tokens } = useTheme();
  const [keepAwakeActive, setKeepAwakeActive] = useState(false);

  useKeepAwakeGuard(keepAwakeActive, 'training-preview');

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label={keepAwakeActive ? 'Screen Awake ON' : 'Screen Awake OFF'} tone={keepAwakeActive ? 'success' : 'neutral'} />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Body Forge & Cardio</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Native keep-awake, background GPS foreground service, and MapLibre OpenFreeMap integration arrive next.
        </Text>
      </View>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Keep Screen Awake Guard</Text>
        <Text style={[styles.cardBody, { color: tokens.textSecondary }]}>
          Test keeping the Android screen awake while logging sets or running timed drills.
        </Text>
        <Button
          label={keepAwakeActive ? 'Turn Off Keep Awake' : 'Keep Screen On'}
          variant={keepAwakeActive ? 'secondary' : 'primary'}
          onPress={() => setKeepAwakeActive((prev) => !prev)}
        />
      </Card>

      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Keyless Map Stack Ready</Text>
        <Text style={[styles.cardBody, { color: tokens.textSecondary }]}>
          Vector tiles configured at {OPENFREEMAP_STYLE_URL} ({OSM_ATTRIBUTION}).
        </Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  cardBody: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
});
