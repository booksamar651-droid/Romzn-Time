export type VoiceLanguage = 'bn' | 'ar' | 'ur' | 'en';
export type AlertEventType = 'sehri' | 'iftar';
export type GeminiVoiceName = 'Kore' | 'Charon' | 'Fenrir' | 'Puck' | 'Zephyr';
export type PushCategory = 'sehri' | 'iftar' | 'prayer' | 'notice' | 'announcement';
export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AsrMadhhab = 'hanafi' | 'standard';
export type CalcMethod = 'karachi' | 'mwl' | 'isna' | 'umm_al_qura';
export type TimeFormat = '12h' | '24h';
export type HijriCalendarMethod = 'local_moon_sighting' | 'islamic_umalqura' | 'islamic_civil';

export interface CustomLocationSelection {
  source: 'preset' | 'gps' | 'custom';
  country: string;
  state: string;
  district: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface PrayerWindowSchedule {
  start: string;
  end: string;
  iqamah?: string | null;
}

export interface DailyPrayerSchedule {
  date: string;
  sehriEnd: string;
  iftarTime: string;
  sunrise?: string;
  taraweehTime?: string | null;
  prayers: Record<PrayerKey, PrayerWindowSchedule>;
  source: 'approved' | 'estimated';
  hijriOverride?: string;
  bengaliOverride?: string;
  updatedAt?: string;
}

export interface CountdownVisibility {
  showTripleDate: boolean;
  showPrayerCountdowns: boolean;
  showSehriCountdown: boolean;
  showIftarCountdown: boolean;
  showTaraweehCountdown: boolean;
}

export interface PrayerSettings {
  country: string;
  state: string;
  district: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  timezone: string;
  defaultTimeFormat: TimeFormat;
  asrMadhhab: AsrMadhhab;
  method: CalcMethod;
  hijriMethod: HijriCalendarMethod;
  hijriOffsetDays: number;
  bengaliOffsetDays: number;
  moonSightingConfirmed: boolean;
  officialRamadanStartDate: string | null;
  moonSightingNote?: string;
  moonSightingConfirmedAt?: string | null;
  moonSightingApprovedBy?: string | null;
  defaultTaraweehTime: string | null;
  countdowns: CountdownVisibility;
}

export interface LocationPreset {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  { id: 'kharibari', label: 'Kharibari (Jamia Area)', latitude: 26.5646, longitude: 88.1449, timezone: 'Asia/Kolkata' },
  { id: 'siliguri', label: 'Siliguri', latitude: 26.7271, longitude: 88.3953, timezone: 'Asia/Kolkata' },
  { id: 'islampur', label: 'Islampur', latitude: 26.2614, longitude: 88.1981, timezone: 'Asia/Kolkata' },
  { id: 'kishanganj', label: 'Kishanganj', latitude: 26.1032, longitude: 87.9377, timezone: 'Asia/Kolkata' },
  { id: 'kolkata', label: 'Kolkata', latitude: 22.5726, longitude: 88.3639, timezone: 'Asia/Kolkata' },
  { id: 'dhaka', label: 'Dhaka', latitude: 23.8103, longitude: 90.4125, timezone: 'Asia/Dhaka' },
  { id: 'makkah', label: 'Makkah', latitude: 21.3891, longitude: 39.8579, timezone: 'Asia/Riyadh' },
];

export interface ReminderRule {
  id: string;
  eventType: AlertEventType;
  minutesBefore: number;
  enabled: boolean;
  label: string;
  messages: Record<VoiceLanguage, string>;
  audioFiles: Partial<Record<VoiceLanguage, string>>;
  playAdhanAfter?: boolean;
}

export interface DateOverride {
  date: string;
  enabled: boolean;
  language?: VoiceLanguage;
  sehriEnabled?: boolean;
  iftarEnabled?: boolean;
  autoAdhanEnabled?: boolean;
  note?: string;
  customRules?: ReminderRule[];
}

export interface TimetableEntry {
  day: number;
  date: string;
  sehriEnd: string;
  iftarTime: string;
}

export interface VoiceSettings {
  locationName: string;
  timezone: string;
  sehriAlertsEnabled: boolean;
  iftarAlertsEnabled: boolean;
  autoAdhanEnabled: boolean;
  defaultLanguage: VoiceLanguage;
  volume: number;
  useGeminiTts: boolean;
  geminiVoice: GeminiVoiceName;
  adhanAudioFile: string | null;
  adhanAudioLabel: string | null;
  rules: ReminderRule[];
  dateOverrides: Record<string, DateOverride>;
}

export interface MadrasaNotice {
  id: string;
  title: string;
  body: string;
  category: 'notice' | 'announcement' | 'prayer';
  pinned: boolean;
  createdAt: string;
  pushSent?: number;
}

export interface PwaConfig {
  appName: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  installPromptEnabled: boolean;
  customIconFile: string | null;
  customIconUrl: string | null;
  appVersion: string;
  releaseNote: string;
  lastPublishedAt: string;
  pushCategories: Record<PushCategory, boolean>;
}

export interface PersonalPreferences {
  locationLabel: string;
  selectedLocation: CustomLocationSelection;
  usePersonalLocation: boolean;
  timeFormat: TimeFormat;
  banglaDateAdjustment: number;
  hijriDateAdjustment: number;
  usePersonalBanglaOffset: boolean;
  usePersonalHijriOffset: boolean;
  hijriMethod: HijriCalendarMethod;
  language: VoiceLanguage;
  sehriAlertsEnabled: boolean;
  iftarAlertsEnabled: boolean;
  sehriIntervals: number[];
  iftarIntervals: number[];
  adhanEnabled: boolean;
  volume: number;
  pushCategories: Record<PushCategory, boolean>;
}

export interface UploadedAudioMeta {
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  purpose: 'adhan' | 'announcement';
  url: string;
}

export interface ScheduledAlertInstance {
  key: string;
  date: string;
  ramadanDay: number;
  ruleId: string;
  eventType: AlertEventType;
  minutesBefore: number;
  targetTimeHHmm: string;
  fireTimeHHmm: string;
  fireTimestamp: number;
  language: VoiceLanguage;
  text: string;
  audioUrl: string | null;
  audioSource: 'upload' | 'tts' | 'adhan-only';
  playAdhanAfter: boolean;
  adhanUrl: string | null;
  fired: boolean;
  isOverride: boolean;
  label: string;
}

export interface FiredAlertRecord {
  key: string;
  firedAt: string;
  date: string;
  eventType: AlertEventType | PushCategory;
  minutesBefore: number;
  language: VoiceLanguage;
  text: string;
  pushSent: number;
  pushFailed: number;
  source: 'scheduled' | 'manual_test';
}

export interface PublicAppState {
  serverTime: number;
  todayDate: string;
  settings: VoiceSettings;
  prayerSettings: PrayerSettings;
  dailyPrayerSchedules: Record<string, DailyPrayerSchedule>;
  todayPrayerSchedule: DailyPrayerSchedule;
  tomorrowPrayerSchedule: DailyPrayerSchedule;
  yesterdayPrayerSchedule: DailyPrayerSchedule;
  pwaConfig: PwaConfig;
  notices: MadrasaNotice[];
  timetable: TimetableEntry[];
  audioLibrary: UploadedAudioMeta[];
  todaySchedule: ScheduledAlertInstance[];
  nextSehri: {
    date: string;
    ramadanDay: number;
    timeHHmm: string;
    timestamp: number;
    source: 'approved' | 'estimated';
  } | null;
  nextIftar: {
    date: string;
    ramadanDay: number;
    timeHHmm: string;
    timestamp: number;
    source: 'approved' | 'estimated';
  } | null;
  nextTaraweeh: {
    date: string;
    timeHHmm: string;
    timestamp: number;
    source: 'approved' | 'estimated';
  } | null;
  firedHistory: FiredAlertRecord[];
  vapidPublicKey: string;
  pushSubscriberCount: number;
  ttsConfigured: boolean;
  adminStatus: {
    hasEnvPasscode: boolean;
    hasClaimedPasscode: boolean;
    setupRequired: boolean;
  };
  portalInfo: PortalInfo;
}

export type AdminRole = 'super_admin' | 'admin';

export interface AdminActivityEntry {
  id: string;
  at: string;
  action:
    | 'setup_completed'
    | 'login_success'
    | 'login_failed'
    | 'login_locked'
    | 'logout'
    | 'password_changed'
    | 'password_reset'
    | 'recovery_code_regenerated'
    | 'reset_failed'
    | 'profile_updated'
    | 'session_revoked'
    | 'portal_info_updated'
    | 'settings_updated'
    | 'timetable_updated'
    | 'prayer_settings_updated'
    | 'moon_sighting_confirmed'
    | 'notice_created'
    | 'notice_deleted';
  actor: string;
  ip: string;
  detail: string;
  severity: 'info' | 'warn' | 'security';
}

export interface AdminSessionSummary {
  id: string;
  username: string;
  role: AdminRole;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  userAgent: string;
  isCurrent: boolean;
}

export interface AdminSecurityState {
  profile: {
    username: string;
    email: string;
    role: AdminRole;
    passwordUpdatedAt: string | null;
    hasRecoveryCode: boolean;
    hasEnvPasscodeOverride: boolean;
    recoveryEmailConfigured: boolean;
  };
  sessions: AdminSessionSummary[];
  activityLog: AdminActivityEntry[];
}

export interface MadrasaInfo {
  name: string;
  arabicName: string;
  tagline: string;
  address: string;
  establishedYear: string;
  phone: string;
  email: string;
  website: string;
  description: Record<VoiceLanguage, string>;
  bannerMessage: string;
  bannerVisible: boolean;
}

export interface DonationInfo {
  enabled: boolean;
  title: string;
  subtitle: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  upiId: string;
  purposes: string[];
  note: string;
}

export interface PortalInfo {
  madrasa: MadrasaInfo;
  donation: DonationInfo;
  customDailyDua?: {
    arabic: string;
    transliteration: string;
    translations: Record<VoiceLanguage, string>;
    reference: string;
  } | null;
}

export interface BackupSnapshotMeta {
  filename: string;
  createdAt: string;
  reason: string;
  actor: string;
  sizeBytes: number;
}

export const LANGUAGE_META: Record<
  VoiceLanguage,
  { name: string; nativeName: string; bcp47: string; dir: 'ltr' | 'rtl' }
> = {
  bn: { name: 'Bengali', nativeName: 'বাংলা', bcp47: 'bn-BD', dir: 'ltr' },
  ar: { name: 'Arabic', nativeName: 'العربية', bcp47: 'ar-SA', dir: 'rtl' },
  ur: { name: 'Urdu', nativeName: 'اردو', bcp47: 'ur-PK', dir: 'rtl' },
  en: { name: 'English', nativeName: 'English', bcp47: 'en-US', dir: 'ltr' },
};

export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Kolkata / Kharibari (IST)' },
  { value: 'Asia/Dhaka', label: 'Dhaka (GMT+6)' },
  { value: 'Asia/Karachi', label: 'Karachi (GMT+5)' },
  { value: 'Asia/Riyadh', label: 'Makkah / Riyadh (GMT+3)' },
  { value: 'Asia/Dubai', label: 'Dubai (GMT+4)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Kuala Lumpur (GMT+8)' },
  { value: 'Asia/Jakarta', label: 'Jakarta (GMT+7)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'America/New_York', label: 'New York (ET)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
];

export const PERSONAL_LOCATION_OPTIONS = LOCATION_PRESETS.map((p) => p.label);
