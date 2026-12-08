import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { SPACING, TYPOGRAPHY } from '@/theme';

export interface OemReliabilityGuide {
  vendorLabel: string;
  warningNote: string;
  steps: string[];
}

export function getOemReliabilityGuide(brandOrManufacturer?: string | null): OemReliabilityGuide {
  const vendor = String(brandOrManufacturer || '').trim().toLowerCase();

  if (vendor.includes('samsung')) {
    return {
      vendorLabel: 'Samsung One UI',
      warningNote:
        'Samsung battery optimization can put apps into Deep Sleep and delay local alarms or locked-screen GPS.',
      steps: [
        'Open Android Settings, tap Apps, select Room Zero, then tap Battery and choose Unrestricted.',
        'Open Settings, Battery and device care, Battery, Background usage limits, and ensure Room Zero is NOT in Sleeping or Deep sleeping apps.',
        'Under App info > Location permissions, select Allow all the time for locked-screen cardio runs.',
      ],
    };
  }

  if (vendor.includes('xiaomi') || vendor.includes('redmi') || vendor.includes('poco')) {
    return {
      vendorLabel: 'Xiaomi MIUI / HyperOS',
      warningNote:
        'Xiaomi aggressively stops background GPS services unless Autostart and No Restrictions are enabled.',
      steps: [
        'Open App info for Room Zero and turn ON Autostart.',
        'Under Battery saver for Room Zero, select No restrictions.',
        'Open the Recent Apps switcher, press and hold Room Zero, and tap the lock icon when running outdoors.',
      ],
    };
  }

  if (vendor.includes('tecno') || vendor.includes('infinix') || vendor.includes('itel')) {
    return {
      vendorLabel: 'Transsion HiOS / XOS',
      warningNote:
        'Tecno, Infinix, and Itel phones pause background GPS unless Phone Master Auto-Start is allowed.',
      steps: [
        'Open Phone Master (or App Management), go to Auto-Start Management, and enable Room Zero.',
        'Open App info > Battery > Battery optimization and set Room Zero to Do not optimize / Unrestricted.',
        'Under App info > Permissions > Location, choose Allow all the time.',
      ],
    };
  }

  if (vendor.includes('oppo') || vendor.includes('realme') || vendor.includes('oneplus')) {
    return {
      vendorLabel: 'ColorOS / OxygenOS',
      warningNote:
        'ColorOS and OxygenOS require explicit Allow Background Activity for uninterrupted cardio GPS.',
      steps: [
        'Open App info > Battery usage and turn ON Allow background activity.',
        'Turn ON Allow auto launch in App info > Battery usage.',
        'Set Location permission to Allow all the time.',
      ],
    };
  }

  if (vendor.includes('vivo') || vendor.includes('iqoo')) {
    return {
      vendorLabel: 'Vivo FuntouchOS / OriginOS',
      warningNote:
        'Vivo restricts background GPS unless High Background Power Usage is turned ON.',
      steps: [
        'Open App info > Battery > Background power consumption management and choose Allow high background power usage.',
        'Enable Autostart inside iManager > App Manager.',
        'Set Location permission to Allow all the time.',
      ],
    };
  }

  return {
    vendorLabel: 'Android Standard Battery Settings',
    warningNote:
      'Setting battery to Unrestricted prevents Android Doze from pausing locked-screen GPS runs and backup alarms.',
    steps: [
      'Open App info > App battery usage and select Unrestricted.',
      'Open App info > Permissions > Location and choose Allow all the time.',
      'Verify App info > Notifications is turned ON for all Room Zero channels.',
    ],
  };
}

export function ReliabilityGuideScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const detectedBrand = Device.brand || Device.manufacturer || 'Android';
  const modelName = Device.modelName || Device.deviceName || 'Device';
  const guide = getOemReliabilityGuide(detectedBrand);

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label={guide.vendorLabel} tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          Battery & Alert Reliability
        </Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Detected phone: {detectedBrand} {modelName}
        </Text>
      </View>

      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          How Room Zero Delivery Works
        </Text>
        <Text style={[styles.body, { color: tokens.textSecondary }]}>
          Telegram messages and remote push alerts are triggered on the Room Zero Node server 24/7,
          even when the app is completely closed. Enabling these phone settings protects locked-screen
          cardio GPS tracking and local backup alarms.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          Recommended Steps ({guide.vendorLabel})
        </Text>
        <Text style={[styles.warningText, { color: tokens.accentText }]}>{guide.warningNote}</Text>
        <View style={styles.stepList}>
          {guide.steps.map((step, index) => (
            <Text key={step} style={[styles.stepText, { color: tokens.textPrimary }]}>
              {index + 1}. {step}
            </Text>
          ))}
        </View>
        <Button
          testID="open-android-settings-btn"
          label="Open Android App Settings"
          onPress={() => void Linking.openSettings()}
        />
      </Card>

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  body: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  warningText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600', lineHeight: 20 },
  stepList: { gap: SPACING[2] },
  stepText: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
});
