import * as LocalAuthentication from 'expo-local-authentication';

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return Boolean(isEnrolled);
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Room Zero'
): Promise<{ success: boolean; error?: string }> {
  try {
    const available = await isBiometricAvailable();
    if (!available) {
      return { success: true };
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use Device PIN',
      disableDeviceFallback: false,
    });
    return {
      success: Boolean(result.success),
      error: result.success ? undefined : 'Biometric authentication cancelled.',
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Biometric check failed.',
    };
  }
}
