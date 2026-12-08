import * as Location from 'expo-location';

export interface LocationPermissionState {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
}

export async function getLocationPermissionState(): Promise<LocationPermissionState> {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  return {
    foregroundGranted: fg.status === 'granted',
    backgroundGranted: bg.status === 'granted',
  };
}

export async function requestForegroundLocationFirst(): Promise<boolean> {
  const res = await Location.requestForegroundPermissionsAsync();
  return res.status === 'granted';
}

export async function requestBackgroundLocation(): Promise<boolean> {
  const fgGranted = await requestForegroundLocationFirst();
  if (!fgGranted) return false;
  const bgRes = await Location.requestBackgroundPermissionsAsync();
  return bgRes.status === 'granted';
}
