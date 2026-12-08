(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => (store.has(k) ? store.get(k)! : null)),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async (k: string) => {
        store.delete(k);
      }),
      clear: jest.fn(async () => {
        store.clear();
      }),
    },
  };
});

jest.mock('expo-secure-store', () => {
  const sec = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => (sec.has(k) ? sec.get(k)! : null)),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      sec.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      sec.delete(k);
    }),
  };
});

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        appEnv: 'development',
        apiUrl: 'http://10.0.2.2:5000/api/v1',
      },
    },
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useSegments: () => [],
  Redirect: () => null,
  Slot: () => null,
}));

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(() => {}),
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: {
    HIGH: 4,
    DEFAULT: 3,
    LOW: 2,
  },
}));

jest.mock('expo-location', () => ({
  Accuracy: {
    Balanced: 3,
    BestForNavigation: 6,
  },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 6.4969, longitude: 2.6289, accuracy: 8 },
    timestamp: 1700000000000,
  })),
  watchPositionAsync: jest.fn(async (_opts: unknown, cb: (loc: unknown) => void) => {
    cb({
      coords: { latitude: 6.4979, longitude: 2.6289, accuracy: 8 },
      timestamp: 1700000015000,
    });
    return { remove: jest.fn() };
  }),
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Map: ({ children, testID }: { children?: React.ReactNode; testID?: string }) =>
      React.createElement(View, { testID: testID || 'mock-maplibre-map' }, children),
    Camera: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(View, { testID: 'mock-maplibre-camera' }, children),
    GeoJSONSource: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(View, { testID: 'mock-maplibre-geojson' }, children),
    Layer: () => React.createElement(View, { testID: 'mock-maplibre-layer' }),
  };
});
