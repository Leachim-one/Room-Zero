export type TreasuryKind = 'expense' | 'income' | 'investment' | 'savings' | 'transfer';
export const PARSER_KINDS: readonly TreasuryKind[];
export type NotificationChannelMode = 'telegram' | 'push' | 'both';
export type PushTypeKey =
  | 'training'
  | 'calendar'
  | 'prayer'
  | 'birthdays'
  | 'motivation'
  | 'chess'
  | 'treasury'
  | 'languages'
  | 'csTrack';

export interface ParsedTreasuryEntry {
  amount: number | null;
  currency: 'NGN' | 'XOF';
  direction: 'expense' | 'income' | 'transfer';
  kind: TreasuryKind;
  typeSource: 'prefix' | 'selected' | 'learned' | 'default';
  category: string;
  subcategory: string;
  forWhom: '' | 'myself' | 'girlfriend' | 'family' | 'others';
  recipient: 'me' | 'girlfriend' | 'responsibilities' | 'others';
  note: string;
  date: string;
  needsClarification: boolean;
  confidence: number;
  conflict?: {
    selectedType: TreasuryKind;
    resolvedType: TreasuryKind;
    reason: string;
  } | null;
}

export function parseEntry(
  rawText: string,
  context?: {
    selectedType?: TreasuryKind;
    userSelectedType?: boolean;
    overrideConflict?: boolean;
    learnedRules?: Array<Record<string, unknown>>;
    categories?: Array<Record<string, unknown>>;
    todayKey?: string;
    timezone?: string;
  }
): ParsedTreasuryEntry;

export function normalizeNoteKey(input?: string): string;
export function forWhomToRecipient(forWhom?: string, categoryName?: string): string;

export const MASKED_AMOUNT_PLACEHOLDER: string;
export function minorToMajor(minorUnits?: number): number;
export function majorToMinor(majorAmount?: number): number;
export function formatCurrencyAmount(
  value: number,
  options?: { currency?: 'NGN' | 'XOF' | string; fromMinor?: boolean; showDecimals?: boolean | null }
): string;
export function formatTelegramMoney(
  value: number,
  options?: { masked?: boolean; currency?: 'NGN' | 'XOF' | string; fromMinor?: boolean; sign?: string }
): string;

export function sanitizeMotivationTypography(
  input?: string,
  options?: { stripBulletPrefix?: boolean }
): string;
export function findForbiddenDashes(input?: string): string[];

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp?: number;
  speed?: number | null;
}

export function haversineMeters(a: GeoPoint, b: GeoPoint): number;
export function computeBearingDeg(a: GeoPoint, b: GeoPoint): number;
export function pointToPolylineDistanceMeters(point: GeoPoint, routeCoords?: GeoPoint[]): number;
export function createLiveRouteTracker(options?: {
  targetDistanceMeters?: number;
  routeCoords?: GeoPoint[];
  turnSteps?: Array<GeoPoint & { instruction?: string; distanceMeters?: number }>;
  offRouteThresholdMeters?: number;
  offRouteDurationMs?: number;
  maxAccuracyMeters?: number;
  minJitterMeters?: number;
  maxSpeedMps?: number;
  gpsGapResetMs?: number;
}): {
  pushPoint(pt: GeoPoint): { accepted: boolean; reason?: string; state: Record<string, unknown>; events: Array<Record<string, unknown>> };
  getState(): Record<string, unknown>;
  setRoute(routeCoords: GeoPoint[], turnSteps?: Array<GeoPoint & { instruction?: string }>): void;
};

export const DEFAULT_TIMEZONE: string;
export function sanitizeTimezone(tz?: string, fallback?: string): string;
export function getLocalDateKey(input?: Date | string | number, tz?: string): string;
export function getLocalTimeHHMM(input?: Date | string | number, tz?: string): string;
export function shiftDateKey(dateKey: string, deltaDays?: number): string;
export function isWithinQuietHours(localTimeHHMM: string, startHHMM?: string, endHHMM?: string): boolean;
export function formatDurationSec(totalSeconds?: number): string;

export interface ThemeTokens {
  mode: 'light' | 'dark';
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgInset: string;
  bgScrim: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentText: string;
  accentTint: string;
  accentBorder: string;
  success: string;
  successText: string;
  successTint: string;
  successBorder: string;
  warning: string;
  warningText: string;
  warningTint: string;
  warningBorder: string;
  danger: string;
  dangerText: string;
  dangerTint: string;
  dangerBorder: string;
  info: string;
  infoText: string;
  infoTint: string;
  infoBorder: string;
}

export const SPACING: Record<1 | 2 | 3 | 4 | 6 | 8 | 10 | 12, number>;
export const RADII: { sm: number; md: number; lg: number; xl: number; full: number };
export const TYPOGRAPHY: { h1: number; h2: number; h3: number; body: number; secondary: number; caption: number };
export const MIN_TOUCH_TARGET: number;
export const LIGHT_THEME: ThemeTokens;
export const DARK_THEME: ThemeTokens;
export const CARD_STYLE: { borderRadius: number; borderWidth: number; padding: number };

export const DEFAULT_CHANNEL_PREFS: Record<PushTypeKey, NotificationChannelMode>;
export const PUSH_TYPE_KEYS: readonly PushTypeKey[];
export const ANDROID_NOTIFICATION_CHANNELS: ReadonlyArray<{ id: string; name: string; importance: string }>;
export const OPENFREEMAP_STYLE_URL: string;
export const OSM_ATTRIBUTION: string;
export const SYNC_COLLECTIONS: readonly string[];

export const ROSARY_MYSTERY_SETS: Readonly<Record<'Joyful' | 'Luminous' | 'Sorrowful' | 'Glorious', readonly string[]>>;
export function getRosaryForDate(localDate?: string): {
  dayIndex: number;
  setName: 'Joyful' | 'Luminous' | 'Sorrowful' | 'Glorious' | string;
  mysteries: readonly string[];
};

export function evaluateRollingChessHabit(
  playedLocalDates?: string[],
  todayLocalDate?: string,
  requiredDistinctDays?: number
): {
  todayLocalDate: string;
  playedCount: number;
  requiredDays: number;
  compliant: boolean;
  todayPlayed: boolean;
  missingDays: number;
  window: Array<{ dateKey: string; played: boolean }>;
};
