import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

export async function enableKeepAwake(tag = 'roomzero-session'): Promise<void> {
  try {
    await activateKeepAwakeAsync(tag);
  } catch {
    // Non-fatal in headless test environments
  }
}

export function disableKeepAwake(tag = 'roomzero-session'): void {
  try {
    deactivateKeepAwake(tag);
  } catch {
    // Non-fatal
  }
}
