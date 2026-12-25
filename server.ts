import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import * as webpush from 'web-push';
import {
  addDaysToDateString,
  createDefaultNotices,
  createDefaultPortalInfo,
  createDefaultPrayerSettings,
  createDefaultPwaConfig,
  createDefaultSettings,
  DEFAULT_RULES,
  formatDateInZone,
  generateSeedTimetable,
} from './server/defaults.js';
import {
  calculateDailyPrayerSchedule,
  validateDailyPrayerWindows,
} from './src/lib/prayerCalc.js';
import type {
  AdminActivityEntry,
  AdminRole,
  AdminSecurityState,
  AdminSessionSummary,
  AsrMadhhab,
  CalcMethod,
  CountdownVisibility,
  DailyPrayerSchedule,
  DateOverride,
  FiredAlertRecord,
  HijriCalendarMethod,
  MadrasaNotice,
  PortalInfo,
  PrayerKey,
  PrayerSettings,
  PrayerWindowSchedule,
  PublicAppState,
  PushCategory,
  PwaConfig,
  ReminderRule,
  ScheduledAlertInstance,
  TimeFormat,
  TimetableEntry,
  UploadedAudioMeta,
  VoiceLanguage,
  VoiceSettings,
} from './src/types.js';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Directories for persistent server data
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const ICON_DIR = path.resolve(DATA_DIR, 'icons');
const TTS_CACHE_DIR = path.resolve(DATA_DIR, 'tts-cache');
const BACKUP_DIR = path.resolve(DATA_DIR, 'backups');
const STATE_FILE = path.resolve(DATA_DIR, 'store.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(ICON_DIR, { recursive: true });
fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

// Dedicated Gemini audio client (v1beta required for gemini-3.8-flash-lite-tts)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface AdminAuthState {
  username: string;
  email: string;
  role: AdminRole;
  claimedHash: string | null;
  claimedSalt: string | null;
  passwordUpdatedAt: string | null;
  recoveryCodeHash: string | null;
  recoveryCodeSalt: string | null;
  resetOtpHash?: string | null;
  resetOtpSalt?: string | null;
  resetOtpExpiresAt?: string | null;
}

interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
}

interface PersistedStore {
  settings: VoiceSettings;
  prayerSettings: PrayerSettings;
  dailyPrayerSchedules: Record<string, DailyPrayerSchedule>;
  pwaConfig: PwaConfig;
  portalInfo: PortalInfo;
  notices: MadrasaNotice[];
  timetable: TimetableEntry[];
  audioLibrary: UploadedAudioMeta[];
  firedHistory: FiredAlertRecord[];
  firedKeys: string[];
  subscriptions: StoredPushSubscription[];
  vapidKeys: { publicKey: string; privateKey: string };
  adminAuth: AdminAuthState;
  activityLog: AdminActivityEntry[];
}

function loadOrCreateStore(): PersistedStore {
  if (fs.existsSync(STATE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<PersistedStore>;
      const defaultSettings = createDefaultSettings();
      const defaultPrayerSettings = createDefaultPrayerSettings();
      const defaultPwa = createDefaultPwaConfig();
      const mergedSettings: VoiceSettings = {
        ...defaultSettings,
        ...(parsed.settings ?? {}),
        rules:
          Array.isArray(parsed.settings?.rules) && parsed.settings.rules.length > 0
            ? parsed.settings.rules
            : structuredClone(DEFAULT_RULES),
        dateOverrides: parsed.settings?.dateOverrides ?? {},
      };
      const mergedPrayerSettings: PrayerSettings = {
        ...defaultPrayerSettings,
        ...(parsed.prayerSettings ?? {}),
        countdowns: {
          ...defaultPrayerSettings.countdowns,
          ...(parsed.prayerSettings?.countdowns ?? {}),
        },
      };
      const mergedPwa: PwaConfig = {
        ...defaultPwa,
        ...(parsed.pwaConfig ?? {}),
        pushCategories: {
          ...defaultPwa.pushCategories,
          ...(parsed.pwaConfig?.pushCategories ?? {}),
        },
      };
      const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
      const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
      const vapidKeys =
        envPublic && envPrivate
          ? { publicKey: envPublic, privateKey: envPrivate }
          : parsed.vapidKeys?.publicKey && parsed.vapidKeys?.privateKey
            ? parsed.vapidKeys
            : webpush.generateVAPIDKeys();
      const defaultPortalInfo = createDefaultPortalInfo();
      const mergedPortalInfo: PortalInfo = {
        madrasa: {
          ...defaultPortalInfo.madrasa,
          ...(parsed.portalInfo?.madrasa ?? {}),
          description: {
            ...defaultPortalInfo.madrasa.description,
            ...(parsed.portalInfo?.madrasa?.description ?? {}),
          },
        },
        donation: {
          ...defaultPortalInfo.donation,
          ...(parsed.portalInfo?.donation ?? {}),
          purposes:
            Array.isArray(parsed.portalInfo?.donation?.purposes) &&
            parsed.portalInfo.donation.purposes.length > 0
              ? parsed.portalInfo.donation.purposes
              : defaultPortalInfo.donation.purposes,
        },
        customDailyDua: parsed.portalInfo?.customDailyDua ?? null,
      };
      const defaultAdminAuth: AdminAuthState = {
        username: 'admin',
        email: '',
        role: 'super_admin',
        claimedHash: null,
        claimedSalt: null,
        passwordUpdatedAt: null,
        recoveryCodeHash: null,
        recoveryCodeSalt: null,
      };
      return {
        settings: mergedSettings,
        prayerSettings: mergedPrayerSettings,
        dailyPrayerSchedules:
          parsed.dailyPrayerSchedules && typeof parsed.dailyPrayerSchedules === 'object'
            ? parsed.dailyPrayerSchedules
            : {},
        pwaConfig: mergedPwa,
        portalInfo: mergedPortalInfo,
        notices:
          Array.isArray(parsed.notices) && parsed.notices.length > 0
            ? parsed.notices
            : createDefaultNotices(),
        timetable:
          Array.isArray(parsed.timetable) && parsed.timetable.length > 0
            ? parsed.timetable
            : generateSeedTimetable(mergedSettings.timezone, mergedPrayerSettings),
        audioLibrary: Array.isArray(parsed.audioLibrary) ? parsed.audioLibrary : [],
        firedHistory: Array.isArray(parsed.firedHistory) ? parsed.firedHistory : [],
        firedKeys: Array.isArray(parsed.firedKeys) ? parsed.firedKeys : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        vapidKeys,
        adminAuth: { ...defaultAdminAuth, ...(parsed.adminAuth ?? {}) },
        activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog.slice(0, 150) : [],
      };
    } catch (err) {
      console.error('Failed to read store.json, recreating default store:', err);
    }
  }

  const settings = createDefaultSettings();
  const prayerSettings = createDefaultPrayerSettings();
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidKeys =
    envPublic && envPrivate ? { publicKey: envPublic, privateKey: envPrivate } : webpush.generateVAPIDKeys();

  const initial: PersistedStore = {
    settings,
    prayerSettings,
    dailyPrayerSchedules: {},
    pwaConfig: createDefaultPwaConfig(),
    portalInfo: createDefaultPortalInfo(),
    notices: createDefaultNotices(),
    timetable: generateSeedTimetable(settings.timezone, prayerSettings),
    audioLibrary: [],
    firedHistory: [],
    firedKeys: [],
    subscriptions: [],
    vapidKeys,
    adminAuth: {
      username: 'admin',
      email: '',
      role: 'super_admin',
      claimedHash: null,
      claimedSalt: null,
      passwordUpdatedAt: null,
      recoveryCodeHash: null,
      recoveryCodeSalt: null,
    },
    activityLog: [],
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2));
  return initial;
}

const store: PersistedStore = loadOrCreateStore();

function persistStore(): void {
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2));
  fs.renameSync(tmpFile, STATE_FILE);
}

// Configure Web Push VAPID details
const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@noor-alert.local';
webpush.setVapidDetails(vapidSubject, store.vapidKeys.publicKey, store.vapidKeys.privateKey);

// In-memory hashed admin sessions (tokens are never written to disk or localStorage)
interface AdminSessionRecord {
  id: string;
  tokenHash: string;
  username: string;
  email: string;
  role: AdminRole;
  createdAt: number;
  lastActiveAt: number;
  expiresAt: number;
  userAgent: string;
  ip: string;
}

const adminSessions = new Map<string, AdminSessionRecord>();
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

// Sliding-window rate limiter & failed-login lockout
interface AttemptBucket {
  count: number;
  firstAt: number;
  lockedUntil: number;
}
const authAttemptBuckets = new Map<string, AttemptBucket>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function getBucketKey(prefix: string, req: Request, identifier = ''): string {
  return `${prefix}:${getClientIp(req)}:${identifier.toLowerCase().trim()}`;
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = authAttemptBuckets.get(key);
  if (!bucket) return { allowed: true, retryAfterSec: 0 };
  if (bucket.lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.lockedUntil - now) / 1000) };
  }
  if (now - bucket.firstAt > RATE_WINDOW_MS) {
    authAttemptBuckets.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): boolean {
  const now = Date.now();
  const existing = authAttemptBuckets.get(key);
  if (!existing || now - existing.firstAt > RATE_WINDOW_MS) {
    authAttemptBuckets.set(key, { count: 1, firstAt: now, lockedUntil: 0 });
    return false;
  }
  existing.count += 1;
  if (existing.count >= MAX_FAILED_ATTEMPTS) {
    existing.lockedUntil = now + LOCKOUT_MS;
    return true;
  }
  return false;
}

function clearRateLimit(key: string): void {
  authAttemptBuckets.delete(key);
}

function recordAdminActivity(
  action: AdminActivityEntry['action'],
  actor: string,
  req: Request,
  detail: string,
  severity: AdminActivityEntry['severity'] = 'info'
): void {
  const entry: AdminActivityEntry = {
    id: `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    at: new Date().toISOString(),
    action,
    actor: (actor || 'unknown').slice(0, 80),
    ip: getClientIp(req),
    detail: detail.slice(0, 220),
    severity,
  };
  store.activityLog = [entry, ...(store.activityLog ?? [])].slice(0, 150);
  persistStore();
}

function hasEnvPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function hashSecret(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 64);
}

function safeEqualStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function verifyStoredSecret(input: string, hashHex: string | null, salt: string | null): boolean {
  if (!hashHex || !salt || typeof input !== 'string' || input.length === 0) return false;
  const derived = hashSecret(input, salt);
  const stored = Buffer.from(hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyPasscode(input: string): boolean {
  if (typeof input !== 'string' || input.length === 0) return false;
  if (hasEnvPasscode()) {
    return safeEqualStrings(input, process.env.ADMIN_PASSCODE!.trim());
  }
  return verifyStoredSecret(input, store.adminAuth.claimedHash, store.adminAuth.claimedSalt);
}

function validateStrongPassword(password: string): string | null {
  if (typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password is too long (max 128 characters).';
  if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must contain at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Password must contain at least one special character.';
  return null;
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(16);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function createAdminSession(req: Request): { token: string; session: AdminSessionRecord } {
  const now = Date.now();
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(token);
  const session: AdminSessionRecord = {
    id: crypto.randomBytes(8).toString('hex'),
    tokenHash,
    username: store.adminAuth.username || 'admin',
    email: store.adminAuth.email || '',
    role: store.adminAuth.role || 'super_admin',
    createdAt: now,
    lastActiveAt: now,
    expiresAt: now + SESSION_TTL_MS,
    userAgent: String(req.headers['user-agent'] || 'Unknown browser').slice(0, 140),
    ip: getClientIp(req),
  };
  adminSessions.set(tokenHash, session);
  // Keep at most 10 active sessions
  if (adminSessions.size > 10) {
    const oldest = Array.from(adminSessions.entries()).sort(
      (a, b) => a[1].lastActiveAt - b[1].lastActiveAt
    )[0];
    if (oldest) adminSessions.delete(oldest[0]);
  }
  return { token, session };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function getSessionFromRequest(req: Request): AdminSessionRecord | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const hash = sha256Hex(token);
  const session = adminSessions.get(hash);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    adminSessions.delete(hash);
    return null;
  }
  return session;
}

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHosts = new Set<string>();
    const fwdHost = req.headers['x-forwarded-host'];
    if (typeof fwdHost === 'string' && fwdHost.trim()) {
      expectedHosts.add(fwdHost.split(',')[0].trim().toLowerCase());
    }
    if (req.headers.host) {
      expectedHosts.add(req.headers.host.toLowerCase());
    }
    if (process.env.APP_URL) {
      try {
        expectedHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
      } catch {
        // ignore invalid APP_URL
      }
    }
    if (expectedHosts.size > 0 && !expectedHosts.has(originHost)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
  } catch {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (session.role !== 'super_admin' && session.role !== 'admin') {
    res.status(403).json({ error: 'Insufficient permissions.' });
    return;
  }
  session.lastActiveAt = Date.now();
  session.expiresAt = Date.now() + SESSION_TTL_MS;
  (req as Request & { adminSession?: AdminSessionRecord }).adminSession = session;
  next();
}

function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAdmin(req, res, () => {
    const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
    if (!session || session.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin permission required.' });
      return;
    }
    next();
  });
}

function buildAdminSecurityState(currentSessionId: string): AdminSecurityState {
  const now = Date.now();
  const sessions: AdminSessionSummary[] = Array.from(adminSessions.values())
    .filter((s) => s.expiresAt > now)
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
    .map((s) => ({
      id: s.id,
      username: s.username,
      role: s.role,
      createdAt: new Date(s.createdAt).toISOString(),
      lastActiveAt: new Date(s.lastActiveAt).toISOString(),
      expiresAt: new Date(s.expiresAt).toISOString(),
      userAgent: s.userAgent,
      isCurrent: s.id === currentSessionId,
    }));

  return {
    profile: {
      username: store.adminAuth.username || 'admin',
      email: store.adminAuth.email || '',
      role: store.adminAuth.role || 'super_admin',
      passwordUpdatedAt: store.adminAuth.passwordUpdatedAt,
      hasRecoveryCode: Boolean(store.adminAuth.recoveryCodeHash),
      hasEnvPasscodeOverride: hasEnvPasscode(),
      recoveryEmailConfigured: isValidEmail(store.adminAuth.email || ''),
    },
    sessions,
    activityLog: (store.activityLog ?? []).slice(0, 80),
  };
}

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function isValidHHmm(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

function isValidDateStr(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isSafeLanguage(value: unknown): value is VoiceLanguage {
  return value === 'bn' || value === 'ar' || value === 'ur' || value === 'en';
}

/**
 * Converts a local calendar date (YYYY-MM-DD) + clock time (HH:mm) in a specific
 * IANA timezone into an exact UTC epoch timestamp in milliseconds.
 */
function localDateTimeToEpochMs(dateStr: string, timeHHmm: string, timeZone: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeHHmm.split(':').map(Number);
  // Start with UTC guess matching wall clock numbers
  const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const getOffsetMs = (epoch: number): number => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(epoch));
    const val = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const h = val('hour') === 24 ? 0 : val('hour');
    const asUtc = Date.UTC(val('year'), val('month') - 1, val('day'), h, val('minute'), val('second'));
    return asUtc - epoch;
  };

  // Two-pass adjustment handles DST transitions accurately
  const offset1 = getOffsetMs(utcGuess);
  const pass1 = utcGuess - offset1;
  const offset2 = getOffsetMs(pass1);
  return utcGuess - offset2;
}

function formatHHmmInZone(epochMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(epochMs));
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h === '24' ? '00' : h}:${m}`;
}

function getSafeAudioUrl(filename: string | null | undefined): string | null {
  if (!filename) return null;
  const clean = path.basename(filename);
  const resolved = path.resolve(UPLOAD_DIR, clean);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return `/api/audio/file/${encodeURIComponent(clean)}`;
}

function getEffectiveDailyPrayerSchedule(dateStr: string): DailyPrayerSchedule {
  const approved = store.dailyPrayerSchedules[dateStr];
  if (approved) {
    return { ...approved, source: 'approved' };
  }
  const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
  const ps = store.prayerSettings;
  const calc = calculateDailyPrayerSchedule(dateStr, {
    latitude: ps.latitude,
    longitude: ps.longitude,
    timezone: tz,
    asrMadhhab: ps.asrMadhhab,
    method: ps.method,
    taraweehDefault: ps.defaultTaraweehTime,
  });
  return {
    date: dateStr,
    sehriEnd: calc.sehriEnd,
    iftarTime: calc.iftarTime,
    sunrise: calc.sunrise,
    taraweehTime: calc.taraweehTime,
    prayers: calc.prayers,
    source: 'estimated',
  };
}

function getEffectiveSehriIftar(dateStr: string): { sehriEnd: string; iftarTime: string; ramadanDay: number; source: 'approved' | 'estimated' } {
  const approved = store.dailyPrayerSchedules[dateStr];
  const row = store.timetable.find((r) => r.date === dateStr);
  if (approved) {
    return {
      sehriEnd: approved.sehriEnd,
      iftarTime: approved.iftarTime,
      ramadanDay: row?.day ?? 0,
      source: 'approved',
    };
  }
  if (row) {
    return {
      sehriEnd: row.sehriEnd,
      iftarTime: row.iftarTime,
      ramadanDay: row.day,
      source: 'approved',
    };
  }
  const calc = getEffectiveDailyPrayerSchedule(dateStr);
  return {
    sehriEnd: calc.sehriEnd,
    iftarTime: calc.iftarTime,
    ramadanDay: 0,
    source: 'estimated',
  };
}

function computeAlertsForDate(dateStr: string): ScheduledAlertInstance[] {
  const entry = getEffectiveSehriIftar(dateStr);
  const override: DateOverride | undefined = store.settings.dateOverrides[dateStr];
  if (override && override.enabled === false) {
    return [];
  }

  // Only emit scheduled alerts if the date has an approved timetable entry or approved daily prayer schedule
  const hasTimetableEntry = store.timetable.some((row) => row.date === dateStr);
  const hasDailyOverride = Boolean(store.dailyPrayerSchedules[dateStr]);
  if (!hasTimetableEntry && !hasDailyOverride) return [];

  const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
  const effectiveLang: VoiceLanguage = override?.language ?? store.settings.defaultLanguage;
  const effectiveSehriEnabled = override?.sehriEnabled ?? store.settings.sehriAlertsEnabled;
  const effectiveIftarEnabled = override?.iftarEnabled ?? store.settings.iftarAlertsEnabled;
  const effectiveAutoAdhan = override?.autoAdhanEnabled ?? store.settings.autoAdhanEnabled;
  const rulesToUse: ReminderRule[] =
    override?.customRules && override.customRules.length > 0 ? override.customRules : store.settings.rules;

  const adhanUrl = effectiveAutoAdhan ? getSafeAudioUrl(store.settings.adhanAudioFile) : null;
  const firedSet = new Set(store.firedKeys);
  const instances: ScheduledAlertInstance[] = [];

  for (const rule of rulesToUse) {
    if (!rule.enabled) continue;
    if (rule.eventType === 'sehri' && !effectiveSehriEnabled) continue;
    if (rule.eventType === 'iftar' && !effectiveIftarEnabled) continue;

    const targetHHmm = rule.eventType === 'sehri' ? entry.sehriEnd : entry.iftarTime;
    if (!isValidHHmm(targetHHmm)) continue;

    const targetEpoch = localDateTimeToEpochMs(dateStr, targetHHmm, tz);
    const fireEpoch = targetEpoch - rule.minutesBefore * 60 * 1000;
    const fireHHmm = formatHHmmInZone(fireEpoch, tz);

    const text =
      rule.messages[effectiveLang]?.trim() ||
      rule.messages.en?.trim() ||
      rule.messages.bn?.trim() ||
      'Scheduled Ramadan reminder.';

    const customUploadFilename = rule.audioFiles?.[effectiveLang] || rule.audioFiles?.en || null;
    const uploadedUrl = getSafeAudioUrl(customUploadFilename);
    const playAdhanAfter = Boolean(rule.eventType === 'iftar' && rule.playAdhanAfter && effectiveAutoAdhan);

    const key = `${dateStr}|${rule.eventType}|${rule.minutesBefore}|${targetHHmm}|${rule.id}`;

    instances.push({
      key,
      date: dateStr,
      ramadanDay: entry.ramadanDay,
      ruleId: rule.id,
      eventType: rule.eventType,
      minutesBefore: rule.minutesBefore,
      targetTimeHHmm: targetHHmm,
      fireTimeHHmm: fireHHmm,
      fireTimestamp: fireEpoch,
      language: effectiveLang,
      text,
      audioUrl: uploadedUrl,
      audioSource: uploadedUrl ? 'upload' : 'tts',
      playAdhanAfter,
      adhanUrl,
      fired: firedSet.has(key),
      isOverride: Boolean(override),
      label: rule.label,
    });
  }

  return instances.sort((a, b) => a.fireTimestamp - b.fireTimestamp);
}

function findNextTarget(eventType: 'sehri' | 'iftar', nowMs: number): PublicAppState['nextSehri'] {
  const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
  const todayDate = formatDateInZone(nowMs, tz);
  // Check today and next 31 dates across approved daily schedules, timetable, or astronomical fallback
  for (let d = 0; d < 32; d++) {
    const dateStr = addDaysToDateString(todayDate, d);
    const info = getEffectiveSehriIftar(dateStr);
    const hhmm = eventType === 'sehri' ? info.sehriEnd : info.iftarTime;
    if (!isValidHHmm(hhmm)) continue;
    const ts = localDateTimeToEpochMs(dateStr, hhmm, tz);
    if (ts > nowMs) {
      return {
        date: dateStr,
        ramadanDay: info.ramadanDay,
        timeHHmm: hhmm,
        timestamp: ts,
        source: info.source,
      };
    }
  }
  return null;
}

function findNextTaraweeh(nowMs: number): PublicAppState['nextTaraweeh'] {
  const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
  const todayDate = formatDateInZone(nowMs, tz);
  for (let d = 0; d < 3; d++) {
    const dateStr = addDaysToDateString(todayDate, d);
    const sched = getEffectiveDailyPrayerSchedule(dateStr);
    const tTime = sched.taraweehTime || store.prayerSettings.defaultTaraweehTime;
    if (!tTime || !isValidHHmm(tTime)) continue;
    const ts = localDateTimeToEpochMs(dateStr, tTime, tz);
    if (ts > nowMs) {
      return {
        date: dateStr,
        timeHHmm: tTime,
        timestamp: ts,
        source: sched.taraweehTime ? sched.source : 'estimated',
      };
    }
  }
  return null;
}

function buildPublicState(): PublicAppState {
  const nowMs = Date.now();
  const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
  const todayDate = formatDateInZone(nowMs, tz);
  const yesterdayDate = addDaysToDateString(todayDate, -1);
  const tomorrowDate = addDaysToDateString(todayDate, 1);
  const envPass = hasEnvPasscode();
  const claimed = Boolean(store.adminAuth.claimedHash);
  return {
    serverTime: nowMs,
    todayDate,
    settings: store.settings,
    prayerSettings: store.prayerSettings,
    dailyPrayerSchedules: store.dailyPrayerSchedules,
    todayPrayerSchedule: getEffectiveDailyPrayerSchedule(todayDate),
    tomorrowPrayerSchedule: getEffectiveDailyPrayerSchedule(tomorrowDate),
    yesterdayPrayerSchedule: getEffectiveDailyPrayerSchedule(yesterdayDate),
    pwaConfig: store.pwaConfig,
    notices: [...store.notices].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    }),
    timetable: store.timetable,
    audioLibrary: store.audioLibrary.filter((a) => fs.existsSync(path.resolve(UPLOAD_DIR, path.basename(a.filename)))),
    todaySchedule: computeAlertsForDate(todayDate),
    nextSehri: findNextTarget('sehri', nowMs),
    nextIftar: findNextTarget('iftar', nowMs),
    nextTaraweeh: findNextTaraweeh(nowMs),
    firedHistory: store.firedHistory.slice(0, 40),
    vapidPublicKey: store.vapidKeys.publicKey,
    pushSubscriberCount: store.subscriptions.length,
    ttsConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    adminStatus: {
      hasEnvPasscode: envPass,
      hasClaimedPasscode: claimed,
      setupRequired: !envPass && !claimed,
    },
    portalInfo: store.portalInfo,
  };
}

// SSE client registry
const sseClients = new Set<Response>();

function broadcastSse(eventName: string, payload: unknown): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

async function sendWebPushToAll(payload: Record<string, unknown>): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  const expiredEndpoints = new Set<string>();
  const bodyStr = JSON.stringify(payload);

  await Promise.allSettled(
    store.subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          bodyStr,
          { TTL: 300 }
        );
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    store.subscriptions = store.subscriptions.filter((s) => !expiredEndpoints.has(s.endpoint));
    persistStore();
  }
  return { sent, failed };
}

function getBcp47(lang: VoiceLanguage): string {
  switch (lang) {
    case 'bn':
      return 'bn-BD';
    case 'ar':
      return 'ar-SA';
    case 'ur':
      return 'ur-PK';
    default:
      return 'en-US';
  }
}

function getLanguageDisplayName(lang: VoiceLanguage): string {
  switch (lang) {
    case 'bn':
      return 'Bengali';
    case 'ar':
      return 'Arabic';
    case 'ur':
      return 'Urdu';
    default:
      return 'English';
  }
}

async function synthesizeTtsToCache(
  text: string,
  lang: VoiceLanguage,
  voiceName: string
): Promise<{ filename: string; url: string }> {
  const safeText = text.trim().slice(0, 800);
  if (!safeText) {
    throw new Error('Announcement text is empty.');
  }
  const safeVoice = ['Kore', 'Charon', 'Fenrir', 'Puck', 'Zephyr'].includes(voiceName) ? voiceName : 'Charon';
  const hash = crypto
    .createHash('sha256')
    .update(`${lang}|${safeVoice}|${safeText}`)
    .digest('hex')
    .slice(0, 24);
  const filename = `${lang}-${safeVoice.toLowerCase()}-${hash}.wav`;
  const targetPath = path.resolve(TTS_CACHE_DIR, filename);

  if (fs.existsSync(targetPath)) {
    return { filename, url: `/api/tts/cache/${encodeURIComponent(filename)}` };
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const langName = getLanguageDisplayName(lang);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: safeText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `Calm, respectful, resonant mosque public address announcement in natural ${langName} pronunciation. Clear pacing.`,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: getBcp47(lang),
          voice: safeVoice,
        },
      ],
    },
    store: false,
  });

  const audioData = interaction.output_audio?.data;
  if (!audioData) {
    throw new Error('Speech synthesis returned no audio data.');
  }
  const wavBuffer = Buffer.from(audioData, 'base64');
  fs.writeFileSync(targetPath, wavBuffer);
  return { filename, url: `/api/tts/cache/${encodeURIComponent(filename)}` };
}

async function triggerScheduledAlert(alert: ScheduledAlertInstance, source: 'scheduled' | 'manual_test') {
  if (source === 'scheduled') {
    if (store.firedKeys.includes(alert.key)) return;
    store.firedKeys.push(alert.key);
    // Cap stored keys to recent 500 entries
    if (store.firedKeys.length > 500) {
      store.firedKeys = store.firedKeys.slice(-500);
    }
  }

  // Pre-synthesize TTS on server if no custom uploaded MP3 is assigned
  let resolvedAudioUrl = alert.audioUrl;
  if (!resolvedAudioUrl && store.settings.useGeminiTts && process.env.GEMINI_API_KEY) {
    try {
      const tts = await synthesizeTtsToCache(alert.text, alert.language, store.settings.geminiVoice);
      resolvedAudioUrl = tts.url;
    } catch (err) {
      console.warn('TTS pre-synthesis fallback to browser speech:', (err as Error).message);
    }
  }

  const titlePrefix = alert.eventType === 'sehri' ? 'Sehri Alert' : 'Iftar Alert';
  const titleTiming =
    alert.minutesBefore === 0
      ? alert.eventType === 'sehri'
        ? 'Sehri Has Ended'
        : 'Iftar Time & Maghrib Adhan'
      : `${alert.minutesBefore} min remaining`;

  const pushPayload = {
    title: `${titlePrefix} · ${titleTiming}`,
    body: alert.text,
    tag: source === 'manual_test' ? `test-${Date.now()}` : alert.key,
    url: '/',
    alertType: alert.eventType,
    lang: alert.language,
    audioUrl: resolvedAudioUrl,
    playAdhan: alert.playAdhanAfter,
    adhanUrl: alert.adhanUrl,
    minutesBefore: alert.minutesBefore,
    isTest: source === 'manual_test',
  };

  // Broadcast immediately to all connected browser clients via SSE
  broadcastSse('alert_triggered', {
    ...pushPayload,
    key: alert.key,
    ruleId: alert.ruleId,
    triggeredAt: Date.now(),
    volume: store.settings.volume,
  });

  const pushCategoryAllowed =
    source === 'manual_test' || store.pwaConfig.pushCategories[alert.eventType] !== false;
  const pushResult = pushCategoryAllowed
    ? await sendWebPushToAll(pushPayload)
    : { sent: 0, failed: 0 };

  const record: FiredAlertRecord = {
    key: alert.key,
    firedAt: new Date().toISOString(),
    date: alert.date,
    eventType: alert.eventType,
    minutesBefore: alert.minutesBefore,
    language: alert.language,
    text: alert.text,
    pushSent: pushResult.sent,
    pushFailed: pushResult.failed,
    source,
  };
  store.firedHistory.unshift(record);
  if (store.firedHistory.length > 100) {
    store.firedHistory = store.firedHistory.slice(0, 100);
  }
  persistStore();
  broadcastSse('state_updated', buildPublicState());
}

// Server-side scheduler loop (checks every 2 seconds in configured timezone)
let schedulerRunning = false;
setInterval(async () => {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    const nowMs = Date.now();
    const tz = isValidTimeZone(store.settings.timezone) ? store.settings.timezone : 'UTC';
    const todayDate = formatDateInZone(nowMs, tz);
    const tomorrowDate = addDaysToDateString(todayDate, 1);

    const candidates = [...computeAlertsForDate(todayDate), ...computeAlertsForDate(tomorrowDate)];
    const GRACE_WINDOW_MS = 90 * 1000;

    for (const alert of candidates) {
      if (alert.fired) continue;
      const delta = nowMs - alert.fireTimestamp;
      if (delta >= 0 && delta <= GRACE_WINDOW_MS) {
        await triggerScheduledAlert(alert, 'scheduled');
      }
    }

    // Prayer time reminder push notifications (Fajr, Dhuhr, Asr, Maghrib, Isha)
    if (store.pwaConfig.pushCategories.prayer && store.subscriptions.length > 0) {
      const todaySched = getEffectiveDailyPrayerSchedule(todayDate);
      const prayerMeta: { key: PrayerKey; label: string; bn: string }[] = [
        { key: 'fajr', label: 'Fajr', bn: 'ফজর' },
        { key: 'dhuhr', label: 'Dhuhr', bn: 'যোহর' },
        { key: 'asr', label: 'Asr', bn: 'আসর' },
        { key: 'maghrib', label: 'Maghrib', bn: 'মাগরিব' },
        { key: 'isha', label: 'Isha', bn: 'এশা' },
      ];
      for (const p of prayerMeta) {
        const startHHmm = todaySched.prayers[p.key]?.start;
        if (!startHHmm || !isValidHHmm(startHHmm)) continue;
        const pKey = `${todayDate}|prayer|${p.key}|${startHHmm}`;
        if (store.firedKeys.includes(pKey)) continue;
        const pEpoch = localDateTimeToEpochMs(todayDate, startHHmm, tz);
        const delta = nowMs - pEpoch;
        if (delta >= 0 && delta <= GRACE_WINDOW_MS) {
          store.firedKeys.push(pKey);
          if (store.firedKeys.length > 500) store.firedKeys = store.firedKeys.slice(-500);
          const pushResult = await sendWebPushToAll({
            title: `${p.label} Prayer Time · ${startHHmm}`,
            body: `It is now time for ${p.label} (${p.bn}) prayer at ${store.settings.locationName}.`,
            tag: pKey,
            url: '/#prayers',
            alertType: 'prayer',
          });
          store.firedHistory.unshift({
            key: pKey,
            firedAt: new Date().toISOString(),
            date: todayDate,
            eventType: 'prayer',
            minutesBefore: 0,
            language: store.settings.defaultLanguage,
            text: `${p.label} prayer reminder (${startHHmm})`,
            pushSent: pushResult.sent,
            pushFailed: pushResult.failed,
            source: 'scheduled',
          });
          persistStore();
          broadcastSse('state_updated', buildPublicState());
        }
      }
    }
  } catch (err) {
    console.error('Scheduler tick error:', err);
  } finally {
    schedulerRunning = false;
  }
}, 2000);

// Multer configuration for custom MP3/audio uploads
const ALLOWED_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.webm']);
const ALLOWED_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.mp3';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only MP3, WAV, M4A, OGG, or WebM audio files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

// Multer configuration for custom PWA logo/icon uploads
const ALLOWED_ICON_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_ICON_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const iconUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ICON_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_ICON_EXTS.has(ext) ? ext : '.png';
      cb(null, `pwa-icon-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_ICON_EXTS.has(ext) || !ALLOWED_ICON_MIMES.has(file.mimetype)) {
      cb(new Error('Only PNG, JPG, or WebP icon images are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function isSafeHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function getIconMime(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Baseline security response headers (no X-Frame-Options so preview iframe stays functional)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=()');
  next();
});

// Database backup helpers (never stores adminAuth password hashes or VAPID private keys in snapshots)
interface BackupPayload {
  meta: {
    version: 1;
    createdAt: string;
    reason: string;
    actor: string;
  };
  data: {
    settings: VoiceSettings;
    prayerSettings: PrayerSettings;
    dailyPrayerSchedules: Record<string, DailyPrayerSchedule>;
    pwaConfig: PwaConfig;
    portalInfo: PortalInfo;
    notices: MadrasaNotice[];
    timetable: TimetableEntry[];
  };
}

function createBackupSnapshot(reason: string, actor = 'system'): {
  filename: string;
  createdAt: string;
  reason: string;
  actor: string;
  sizeBytes: number;
} {
  const createdAt = new Date().toISOString();
  const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32) || 'manual';
  const filename = `backup-${Date.now()}-${safeReason}.json`;
  const payload: BackupPayload = {
    meta: {
      version: 1,
      createdAt,
      reason: reason.slice(0, 120),
      actor: actor.slice(0, 60),
    },
    data: {
      settings: store.settings,
      prayerSettings: store.prayerSettings,
      dailyPrayerSchedules: store.dailyPrayerSchedules,
      pwaConfig: store.pwaConfig,
      portalInfo: store.portalInfo,
      notices: store.notices,
      timetable: store.timetable,
    },
  };
  const serialized = JSON.stringify(payload, null, 2);
  const fullPath = path.resolve(BACKUP_DIR, filename);
  fs.writeFileSync(fullPath, serialized, 'utf8');

  // Keep only the 25 most recent backup snapshots
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();
  for (const oldFile of files.slice(25)) {
    const oldPath = path.resolve(BACKUP_DIR, path.basename(oldFile));
    if (oldPath.startsWith(BACKUP_DIR + path.sep) && fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }

  return {
    filename,
    createdAt,
    reason: payload.meta.reason,
    actor: payload.meta.actor,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
  };
}

function listBackupSnapshots() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json') && /^backup-\d+-[a-zA-Z0-9_-]+\.json$/.test(f))
    .sort()
    .reverse();
  return files.map((filename) => {
    const fullPath = path.resolve(BACKUP_DIR, filename);
    const stat = fs.statSync(fullPath);
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as Partial<BackupPayload>;
      return {
        filename,
        createdAt: parsed.meta?.createdAt || stat.mtime.toISOString(),
        reason: parsed.meta?.reason || 'Snapshot',
        actor: parsed.meta?.actor || 'admin',
        sizeBytes: stat.size,
      };
    } catch {
      return {
        filename,
        createdAt: stat.mtime.toISOString(),
        reason: 'Snapshot',
        actor: 'admin',
        sizeBytes: stat.size,
      };
    }
  });
}

// Dynamic Web App Manifest reflecting Admin PWA settings in real time
app.get('/manifest.webmanifest', (_req, res) => {
  const cfg = store.pwaConfig;
  const customIconPath =
    cfg.customIconFile && fs.existsSync(path.resolve(ICON_DIR, path.basename(cfg.customIconFile)))
      ? `/api/pwa/icon/${encodeURIComponent(path.basename(cfg.customIconFile))}`
      : null;

  const icons = [
    ...(customIconPath
      ? [
          {
            src: customIconPath,
            sizes: '192x192',
            type: getIconMime(cfg.customIconFile!),
            purpose: 'any',
          },
          {
            src: customIconPath,
            sizes: '512x512',
            type: getIconMime(cfg.customIconFile!),
            purpose: 'any',
          },
        ]
      : [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ]),
    { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ];

  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'no-cache');
  res.json({
    id: '/',
    name: cfg.appName || 'Ramadan 1448 - Jamia Islamia',
    short_name: (cfg.shortName || 'Ramadan 1448').slice(0, 12),
    description: cfg.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    theme_color: isSafeHexColor(cfg.themeColor) ? cfg.themeColor : '#0F5132',
    background_color: isSafeHexColor(cfg.backgroundColor) ? cfg.backgroundColor : '#F8F6F1',
    icons,
    shortcuts: [
      {
        name: 'Sehri & Iftar Countdowns',
        short_name: 'Countdowns',
        url: '/#countdowns',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Ramadan Timetable',
        short_name: 'Timetable',
        url: '/#timetable',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Personal Preferences',
        short_name: 'My Settings',
        url: '/#personal',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Madrasa Notices',
        short_name: 'Notices',
        url: '/#notices',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  });
});

// Serve uploaded custom PWA icon safely with path confinement
app.get('/api/pwa/icon/:filename', (req, res) => {
  const clean = path.basename(String(req.params.filename || ''));
  const resolved = path.resolve(ICON_DIR, clean);
  if (!resolved.startsWith(ICON_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Icon not found.' });
    return;
  }
  res.setHeader('Content-Type', getIconMime(clean));
  res.sendFile(resolved);
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, serverTime: Date.now() });
});

// Public state hydration
app.get('/api/state', (_req, res) => {
  res.json(buildPublicState());
});

// Real-time SSE stream for live alerts and schedule updates
app.get('/api/events/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`event: connected\ndata: ${JSON.stringify({ serverTime: Date.now() })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Apply CSRF same-origin check to all /api/admin mutations
app.use('/api/admin', verifySameOrigin);

// Admin auth status & claim/login/security/recovery
app.get('/api/admin/status', (req, res) => {
  const session = getSessionFromRequest(req);
  res.json({
    authenticated: Boolean(session),
    role: session?.role ?? null,
    username: session?.username ?? null,
    hasEnvPasscode: hasEnvPasscode(),
    hasClaimedPasscode: Boolean(store.adminAuth.claimedHash),
    setupRequired: !hasEnvPasscode() && !store.adminAuth.claimedHash,
  });
});

app.post('/api/admin/claim', (req, res) => {
  if (hasEnvPasscode() || store.adminAuth.claimedHash) {
    res.status(409).json({ error: 'Admin account is already configured.' });
    return;
  }
  const { username, email, password, confirmPassword, passcode } = req.body as {
    username?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    passcode?: string;
  };
  const chosenPassword = typeof password === 'string' ? password : typeof passcode === 'string' ? passcode : '';
  const pwErr = validateStrongPassword(chosenPassword);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }
  if (typeof confirmPassword === 'string' && confirmPassword !== chosenPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  const cleanUser = (username || 'admin').trim().slice(0, 48);
  if (cleanUser.length < 3) {
    res.status(400).json({ error: 'Username must be at least 3 characters.' });
    return;
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please provide a valid admin recovery email address.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSecret(chosenPassword, salt).toString('hex');
  const recoveryCode = generateRecoveryCode();
  const recoverySalt = crypto.randomBytes(16).toString('hex');
  const recoveryHash = hashSecret(normalizeRecoveryCode(recoveryCode), recoverySalt).toString('hex');

  store.adminAuth = {
    username: cleanUser,
    email: cleanEmail,
    role: 'super_admin',
    claimedHash: hash,
    claimedSalt: salt,
    passwordUpdatedAt: new Date().toISOString(),
    recoveryCodeHash: recoveryHash,
    recoveryCodeSalt: recoverySalt,
  };
  recordAdminActivity('setup_completed', cleanUser, req, 'Initial Super Admin account claimed and secured.');

  const { token, session } = createAdminSession(req);
  broadcastSse('state_updated', buildPublicState());
  res.json({
    token,
    admin: {
      username: session.username,
      email: session.email,
      role: session.role,
    },
    recoveryCode,
    message: 'Admin account created. Save your one-time recovery code safely.',
  });
});

app.post('/api/admin/login', (req, res) => {
  const { identifier, email, username, password, passcode } = req.body as {
    identifier?: string;
    email?: string;
    username?: string;
    password?: string;
    passcode?: string;
  };
  const idInput = (identifier || email || username || '').trim();
  const pwInput = typeof password === 'string' ? password : typeof passcode === 'string' ? passcode : '';
  const bucketKey = getBucketKey('login', req, idInput);
  const ipBucketKey = getBucketKey('login-ip', req, 'all');

  const rate = checkRateLimit(bucketKey);
  const ipRate = checkRateLimit(ipBucketKey);
  if (!rate.allowed || !ipRate.allowed) {
    const retryAfter = Math.max(rate.retryAfterSec, ipRate.retryAfterSec);
    res.setHeader('Retry-After', String(retryAfter));
    res.status(429).json({
      error: `Too many failed login attempts. Please wait ${Math.ceil(retryAfter / 60)} minute(s) before trying again.`,
      retryAfterSeconds: retryAfter,
    });
    return;
  }

  const passwordOk = verifyPasscode(pwInput);
  let identityOk = true;

  // When using the claimed account (not ADMIN_PASSCODE env override), also verify username or email
  if (!hasEnvPasscode() && store.adminAuth.claimedHash) {
    if (!idInput) {
      identityOk = false;
    } else {
      const normalizedId = idInput.toLowerCase();
      const storedUser = (store.adminAuth.username || 'admin').toLowerCase();
      const storedEmail = (store.adminAuth.email || '').toLowerCase();
      const userMatch = safeEqualStrings(normalizedId, storedUser);
      const emailMatch = storedEmail.length > 0 && safeEqualStrings(normalizedId, storedEmail);
      identityOk = userMatch || emailMatch;
    }
  }

  if (!identityOk || !passwordOk) {
    const lockedUser = recordFailedAttempt(bucketKey);
    const lockedIp = recordFailedAttempt(ipBucketKey);
    if (lockedUser || lockedIp) {
      recordAdminActivity(
        'login_locked',
        idInput || 'unknown',
        req,
        'Account login temporarily locked after 5 consecutive failed attempts.',
        'security'
      );
      res.status(429).json({
        error: 'Too many failed login attempts. Locked for 15 minutes for security.',
        retryAfterSeconds: Math.ceil(LOCKOUT_MS / 1000),
      });
      return;
    }
    recordAdminActivity('login_failed', idInput || 'unknown', req, 'Invalid login credentials supplied.', 'warn');
    res.status(401).json({ error: 'Invalid username/email or password.' });
    return;
  }

  clearRateLimit(bucketKey);
  clearRateLimit(ipBucketKey);
  const { token, session } = createAdminSession(req);
  recordAdminActivity('login_success', session.username, req, `Signed in to Admin Panel (${session.role}).`);
  res.json({
    token,
    admin: {
      username: session.username,
      email: session.email,
      role: session.role,
    },
  });
});

app.post('/api/admin/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const hash = sha256Hex(token);
    const session = adminSessions.get(hash);
    if (session) {
      adminSessions.delete(hash);
      recordAdminActivity('logout', session.username, req, 'Signed out of Admin Panel.');
    }
  }
  res.json({ ok: true });
});

app.get('/api/admin/security', requireAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  res.json(buildAdminSecurityState(session.id));
});

app.put('/api/admin/security/profile', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const { username, email } = req.body as { username?: string; email?: string };
  const cleanUser = typeof username === 'string' ? username.trim().slice(0, 48) : store.adminAuth.username;
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : store.adminAuth.email;

  if (cleanUser.length < 3) {
    res.status(400).json({ error: 'Username must be at least 3 characters.' });
    return;
  }
  if (!isValidEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid recovery email address.' });
    return;
  }

  store.adminAuth.username = cleanUser;
  store.adminAuth.email = cleanEmail;
  session.username = cleanUser;
  session.email = cleanEmail;
  recordAdminActivity('profile_updated', cleanUser, req, 'Updated admin username or recovery email.', 'security');
  res.json(buildAdminSecurityState(session.id));
});

app.post('/api/admin/change-password', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  if (hasEnvPasscode()) {
    res.status(409).json({
      error: 'An environment secret (ADMIN_PASSCODE) is currently active and overrides stored passwords. Update ADMIN_PASSCODE in Secrets to change it.',
    });
    return;
  }

  const bucketKey = getBucketKey('change-pw', req, session.username);
  const rate = checkRateLimit(bucketKey);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      error: `Too many failed password attempts. Please wait ${Math.ceil(rate.retryAfterSec / 60)} minute(s) before trying again.`,
    });
    return;
  }

  const { currentPassword, newPassword, confirmNewPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
    confirmNewPassword?: string;
  };

  if (typeof currentPassword !== 'string' || !verifyPasscode(currentPassword)) {
    const locked = recordFailedAttempt(bucketKey);
    recordAdminActivity(
      locked ? 'login_locked' : 'login_failed',
      session.username,
      req,
      locked
        ? 'Password change temporarily locked after 5 failed current-password attempts.'
        : 'Failed password change attempt: current password did not match.',
      'security'
    );
    res.status(locked ? 429 : 401).json({
      error: locked
        ? 'Too many incorrect current-password attempts. Locked for 15 minutes for security.'
        : 'Current password is incorrect.',
    });
    return;
  }

  const pwErr = validateStrongPassword(newPassword || '');
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  if (newPassword !== confirmNewPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  if (currentPassword === newPassword) {
    res.status(400).json({ error: 'New password must be different from your current password.' });
    return;
  }

  clearRateLimit(bucketKey);
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSecret(newPassword!, salt).toString('hex');
  store.adminAuth.claimedHash = hash;
  store.adminAuth.claimedSalt = salt;
  store.adminAuth.passwordUpdatedAt = new Date().toISOString();
  // Clear any pending reset OTP on password change
  store.adminAuth.resetOtpHash = null;
  store.adminAuth.resetOtpSalt = null;
  store.adminAuth.resetOtpExpiresAt = null;

  // Invalidate ALL active sessions for security so admin must sign in again
  adminSessions.clear();
  recordAdminActivity(
    'password_changed',
    session.username,
    req,
    'Admin password changed. All active sessions signed out.',
    'security'
  );

  res.json({
    ok: true,
    requiresRelogin: true,
    message: 'Password changed successfully. All active sessions have been signed out. Please log in again with your new password.',
  });
});

app.post('/api/admin/security/regenerate-recovery-code', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const bucketKey = getBucketKey('regen-code', req, session.username);
  const rate = checkRateLimit(bucketKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Please wait ${Math.ceil(rate.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }
  const { currentPassword } = req.body as { currentPassword?: string };
  if (typeof currentPassword !== 'string' || !verifyPasscode(currentPassword)) {
    recordFailedAttempt(bucketKey);
    res.status(401).json({ error: 'Current password is required to regenerate the recovery code.' });
    return;
  }
  clearRateLimit(bucketKey);
  const recoveryCode = generateRecoveryCode();
  const recoverySalt = crypto.randomBytes(16).toString('hex');
  store.adminAuth.recoveryCodeSalt = recoverySalt;
  store.adminAuth.recoveryCodeHash = hashSecret(
    normalizeRecoveryCode(recoveryCode),
    recoverySalt
  ).toString('hex');
  recordAdminActivity(
    'recovery_code_regenerated',
    session.username,
    req,
    'Generated a new one-time password recovery code.',
    'security'
  );
  res.json({
    ok: true,
    recoveryCode,
    security: buildAdminSecurityState(session.id),
  });
});

// Issue a time-limited single-use 6-digit Reset OTP (expires in 15 minutes, stored scrypt-hashed)
app.post('/api/admin/security/issue-reset-otp', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const { currentPassword } = req.body as { currentPassword?: string };
  if (typeof currentPassword !== 'string' || !verifyPasscode(currentPassword)) {
    res.status(401).json({ error: 'Current password is required to generate a reset OTP.' });
    return;
  }
  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  store.adminAuth.resetOtpSalt = salt;
  store.adminAuth.resetOtpHash = hashSecret(otp, salt).toString('hex');
  store.adminAuth.resetOtpExpiresAt = expiresAt;
  recordAdminActivity(
    'recovery_code_regenerated',
    session.username,
    req,
    'Issued a 15-minute single-use password reset OTP.',
    'security'
  );
  res.json({
    ok: true,
    otp,
    expiresAt,
    security: buildAdminSecurityState(session.id),
  });
});

app.delete('/api/admin/security/sessions/:id', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const targetId = String(req.params.id || '');
  let removed = false;
  for (const [hash, rec] of adminSessions.entries()) {
    if (rec.id === targetId && rec.id !== session.id) {
      adminSessions.delete(hash);
      removed = true;
      break;
    }
  }
  if (removed) {
    recordAdminActivity('session_revoked', session.username, req, `Revoked active session ${targetId}.`, 'security');
  }
  res.json(buildAdminSecurityState(session.id));
});

// Super Admin: Database Backup & Restore (never exposes hashes/secrets; auto-snapshots before restore)
app.get('/api/admin/backups', requireSuperAdmin, (_req, res) => {
  res.json({ backups: listBackupSnapshots() });
});

app.post('/api/admin/backups', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 80)
      : 'Manual backup';
  const created = createBackupSnapshot(reason, session.username);
  recordAdminActivity('settings_updated', session.username, req, `Created database backup: ${created.filename}`, 'security');
  res.json({ created, backups: listBackupSnapshots() });
});

app.get('/api/admin/backups/:filename/download', requireSuperAdmin, (req, res) => {
  const clean = path.basename(String(req.params.filename || ''));
  if (!/^backup-\d+-[a-zA-Z0-9_-]+\.json$/.test(clean)) {
    res.status(400).json({ error: 'Invalid backup filename.' });
    return;
  }
  const resolved = path.resolve(BACKUP_DIR, clean);
  if (!resolved.startsWith(BACKUP_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Backup file not found.' });
    return;
  }
  res.setHeader('Content-Disposition', `attachment; filename="${clean}"`);
  res.setHeader('Content-Type', 'application/json');
  res.sendFile(resolved);
});

app.post('/api/admin/backups/restore', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const { filename } = req.body as { filename?: string };
  const clean = path.basename(String(filename || ''));
  if (!/^backup-\d+-[a-zA-Z0-9_-]+\.json$/.test(clean)) {
    res.status(400).json({ error: 'Invalid backup filename.' });
    return;
  }
  const resolved = path.resolve(BACKUP_DIR, clean);
  if (!resolved.startsWith(BACKUP_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Backup file not found.' });
    return;
  }

  let parsed: BackupPayload;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as BackupPayload;
    if (!parsed?.data || !parsed.data.settings || !parsed.data.prayerSettings || !Array.isArray(parsed.data.timetable)) {
      throw new Error('Invalid backup structure');
    }
  } catch {
    res.status(400).json({ error: 'Backup file is invalid or corrupted.' });
    return;
  }

  // Always create an automatic safety snapshot before restoring
  createBackupSnapshot('pre-restore-auto', session.username);

  // Restore official data while preserving active adminAuth credentials & VAPID keys
  store.settings = parsed.data.settings;
  store.prayerSettings = parsed.data.prayerSettings;
  store.dailyPrayerSchedules = parsed.data.dailyPrayerSchedules ?? {};
  store.pwaConfig = parsed.data.pwaConfig ?? store.pwaConfig;
  store.portalInfo = parsed.data.portalInfo ?? store.portalInfo;
  store.notices = Array.isArray(parsed.data.notices) ? parsed.data.notices : store.notices;
  store.timetable = parsed.data.timetable;
  persistStore();

  recordAdminActivity(
    'settings_updated',
    session.username,
    req,
    `Restored database snapshot from ${clean} (admin credentials preserved).`,
    'security'
  );

  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ ok: true, state, backups: listBackupSnapshots() });
});

app.delete('/api/admin/backups/:filename', requireSuperAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const clean = path.basename(String(req.params.filename || ''));
  if (!/^backup-\d+-[a-zA-Z0-9_-]+\.json$/.test(clean)) {
    res.status(400).json({ error: 'Invalid backup filename.' });
    return;
  }
  const resolved = path.resolve(BACKUP_DIR, clean);
  if (resolved.startsWith(BACKUP_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
    recordAdminActivity('settings_updated', session.username, req, `Deleted database backup ${clean}.`, 'warn');
  }
  res.json({ backups: listBackupSnapshots() });
});

// Forgot Password / Recovery-Code Reset (strictly rate-limited, no account leak, invalidates all sessions)
app.post('/api/admin/forgot-password/reset', (req, res) => {
  if (hasEnvPasscode()) {
    res.status(409).json({
      error: 'An environment secret (ADMIN_PASSCODE) overrides password reset. Update it in Secrets.',
    });
    return;
  }
  const { email, recoveryCode, newPassword, confirmNewPassword } = req.body as {
    email?: string;
    recoveryCode?: string;
    newPassword?: string;
    confirmNewPassword?: string;
  };
  const cleanEmail = (email || '').trim().toLowerCase();
  const bucketKey = getBucketKey('reset', req, cleanEmail);
  const ipBucketKey = getBucketKey('reset-ip', req, 'all');
  const rate = checkRateLimit(bucketKey);
  const ipRate = checkRateLimit(ipBucketKey);
  if (!rate.allowed || !ipRate.allowed) {
    const retryAfter = Math.max(rate.retryAfterSec, ipRate.retryAfterSec);
    res.status(429).json({
      error: `Too many reset attempts. Please wait ${Math.ceil(retryAfter / 60)} minute(s).`,
    });
    return;
  }

  const pwErr = validateStrongPassword(newPassword || '');
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }
  if (newPassword !== confirmNewPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  const emailMatches =
    Boolean(store.adminAuth.email) &&
    safeEqualStrings(cleanEmail, store.adminAuth.email.toLowerCase());
  const rawCode = (recoveryCode || '').trim();
  const recoveryCodeMatches = verifyStoredSecret(
    normalizeRecoveryCode(rawCode),
    store.adminAuth.recoveryCodeHash,
    store.adminAuth.recoveryCodeSalt
  );
  const otpNotExpired =
    Boolean(store.adminAuth.resetOtpExpiresAt) &&
    new Date(store.adminAuth.resetOtpExpiresAt!).getTime() > Date.now();
  const otpMatches =
    otpNotExpired &&
    /^\d{6}$/.test(rawCode) &&
    verifyStoredSecret(
      rawCode,
      store.adminAuth.resetOtpHash ?? null,
      store.adminAuth.resetOtpSalt ?? null
    );

  if (!emailMatches || (!recoveryCodeMatches && !otpMatches)) {
    recordFailedAttempt(bucketKey);
    recordFailedAttempt(ipBucketKey);
    recordAdminActivity(
      'reset_failed',
      cleanEmail || 'unknown',
      req,
      'Failed password reset attempt (email, recovery code, or OTP mismatch/expired).',
      'security'
    );
    res.status(401).json({
      error: 'Unable to verify recovery credentials. Check your registered email and active recovery code or OTP.',
    });
    return;
  }

  clearRateLimit(bucketKey);
  clearRateLimit(ipBucketKey);

  // Rotate password and single-use recovery code atomically; clear any pending OTP
  const newSalt = crypto.randomBytes(16).toString('hex');
  store.adminAuth.claimedSalt = newSalt;
  store.adminAuth.claimedHash = hashSecret(newPassword!, newSalt).toString('hex');
  store.adminAuth.passwordUpdatedAt = new Date().toISOString();
  store.adminAuth.resetOtpHash = null;
  store.adminAuth.resetOtpSalt = null;
  store.adminAuth.resetOtpExpiresAt = null;

  const nextRecoveryCode = generateRecoveryCode();
  const nextRecSalt = crypto.randomBytes(16).toString('hex');
  store.adminAuth.recoveryCodeSalt = nextRecSalt;
  store.adminAuth.recoveryCodeHash = hashSecret(
    normalizeRecoveryCode(nextRecoveryCode),
    nextRecSalt
  ).toString('hex');

  adminSessions.clear();
  recordAdminActivity(
    'password_reset',
    store.adminAuth.username,
    req,
    'Password reset using verified recovery code. Recovery code rotated and all sessions cleared.',
    'security'
  );

  res.json({
    ok: true,
    nextRecoveryCode,
    message: 'Password reset successful. Save your new one-time recovery code and log in with your new password.',
  });
});

// Admin: Update Public Portal Info (Madrasa Info, Donation Info, Optional Custom Daily Dua)
app.put('/api/admin/portal-info', requireAdmin, (req, res) => {
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession!;
  const body = (req.body ?? {}) as Partial<PortalInfo>;
  const cur = store.portalInfo;

  const cleanStr = (val: unknown, fallback: string, max = 300) =>
    typeof val === 'string' ? val.trim().slice(0, max) : fallback;

  const website = cleanStr(body.madrasa?.website, cur.madrasa.website, 200);
  if (!isSafeHttpUrl(website)) {
    res.status(400).json({ error: 'Website URL must start with https:// or http://.' });
    return;
  }

  const nextPurposes = Array.isArray(body.donation?.purposes)
    ? body.donation.purposes
        .map((p) => (typeof p === 'string' ? p.trim().slice(0, 120) : ''))
        .filter(Boolean)
        .slice(0, 12)
    : cur.donation.purposes;

  store.portalInfo = {
    madrasa: {
      name: cleanStr(body.madrasa?.name, cur.madrasa.name, 120) || cur.madrasa.name,
      arabicName: cleanStr(body.madrasa?.arabicName, cur.madrasa.arabicName, 160),
      tagline: cleanStr(body.madrasa?.tagline, cur.madrasa.tagline, 180),
      address: cleanStr(body.madrasa?.address, cur.madrasa.address, 220),
      establishedYear: cleanStr(body.madrasa?.establishedYear, cur.madrasa.establishedYear, 20),
      phone: cleanStr(body.madrasa?.phone, cur.madrasa.phone, 40),
      email: cleanStr(body.madrasa?.email, cur.madrasa.email, 120),
      website,
      description: {
        bn: cleanStr(body.madrasa?.description?.bn, cur.madrasa.description.bn, 900),
        ar: cleanStr(body.madrasa?.description?.ar, cur.madrasa.description.ar, 900),
        ur: cleanStr(body.madrasa?.description?.ur, cur.madrasa.description.ur, 900),
        en: cleanStr(body.madrasa?.description?.en, cur.madrasa.description.en, 900),
      },
      bannerMessage: cleanStr(body.madrasa?.bannerMessage, cur.madrasa.bannerMessage, 240),
      bannerVisible:
        typeof body.madrasa?.bannerVisible === 'boolean'
          ? body.madrasa.bannerVisible
          : cur.madrasa.bannerVisible,
    },
    donation: {
      enabled:
        typeof body.donation?.enabled === 'boolean' ? body.donation.enabled : cur.donation.enabled,
      title: cleanStr(body.donation?.title, cur.donation.title, 120),
      subtitle: cleanStr(body.donation?.subtitle, cur.donation.subtitle, 180),
      bankName: cleanStr(body.donation?.bankName, cur.donation.bankName, 100),
      accountName: cleanStr(body.donation?.accountName, cur.donation.accountName, 120),
      accountNumber: cleanStr(body.donation?.accountNumber, cur.donation.accountNumber, 60),
      ifscCode: cleanStr(body.donation?.ifscCode, cur.donation.ifscCode, 30),
      branch: cleanStr(body.donation?.branch, cur.donation.branch, 100),
      upiId: cleanStr(body.donation?.upiId, cur.donation.upiId, 100),
      purposes: nextPurposes.length > 0 ? nextPurposes : cur.donation.purposes,
      note: cleanStr(body.donation?.note, cur.donation.note, 300),
    },
    customDailyDua:
      body.customDailyDua === null
        ? null
        : body.customDailyDua && body.customDailyDua.arabic?.trim()
          ? {
              arabic: cleanStr(body.customDailyDua.arabic, '', 500),
              transliteration: cleanStr(body.customDailyDua.transliteration, '', 500),
              reference: cleanStr(body.customDailyDua.reference, '', 120),
              translations: {
                bn: cleanStr(body.customDailyDua.translations?.bn, '', 500),
                ar: cleanStr(body.customDailyDua.translations?.ar, '', 500),
                ur: cleanStr(body.customDailyDua.translations?.ur, '', 500),
                en: cleanStr(body.customDailyDua.translations?.en, '', 500),
              },
            }
          : cur.customDailyDua,
  };

  recordAdminActivity('portal_info_updated', session.username, req, 'Updated public Madrasa & Donation information.');
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Serve uploaded audio safely with path traversal check
app.get('/api/audio/file/:filename', (req, res) => {
  const clean = path.basename(String(req.params.filename || ''));
  const resolved = path.resolve(UPLOAD_DIR, clean);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Audio file not found.' });
    return;
  }
  res.sendFile(resolved);
});

// Serve cached synthesized WAV TTS safely
app.get('/api/tts/cache/:filename', (req, res) => {
  const clean = path.basename(String(req.params.filename || ''));
  const resolved = path.resolve(TTS_CACHE_DIR, clean);
  if (!resolved.startsWith(TTS_CACHE_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Synthesized audio not found.' });
    return;
  }
  res.setHeader('Content-Type', 'audio/wav');
  res.sendFile(resolved);
});

// Synthesize TTS on demand (publicly usable for previewing today's announcements too)
app.post('/api/tts/synthesize', async (req, res) => {
  try {
    const { text, lang, voice } = req.body as {
      text?: string;
      lang?: string;
      voice?: string;
    };
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }
    const safeLang: VoiceLanguage = isSafeLanguage(lang) ? lang : store.settings.defaultLanguage;
    const result = await synthesizeTtsToCache(text, safeLang, voice || store.settings.geminiVoice);
    res.json(result);
  } catch (err) {
    const message = (err as Error).message || 'Failed to synthesize voice.';
    res.status(502).json({ error: message });
  }
});

// Web Push subscription endpoints
app.post('/api/push/subscribe', (req, res) => {
  const sub = req.body as StoredPushSubscription;
  if (
    !sub ||
    typeof sub.endpoint !== 'string' ||
    !sub.endpoint.startsWith('https://') ||
    typeof sub.keys?.p256dh !== 'string' ||
    typeof sub.keys?.auth !== 'string'
  ) {
    res.status(400).json({ error: 'Invalid push subscription object.' });
    return;
  }

  const existing = store.subscriptions.findIndex((s) => s.endpoint === sub.endpoint);
  const record: StoredPushSubscription = {
    endpoint: sub.endpoint,
    keys: {
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
    createdAt: new Date().toISOString(),
  };
  if (existing >= 0) {
    store.subscriptions[existing] = record;
  } else {
    store.subscriptions.push(record);
  }
  persistStore();
  broadcastSse('state_updated', buildPublicState());
  res.json({ ok: true, subscriberCount: store.subscriptions.length });
});

app.post('/api/push/unsubscribe', (req, res) => {
  const { endpoint } = req.body as { endpoint?: string };
  if (typeof endpoint === 'string') {
    store.subscriptions = store.subscriptions.filter((s) => s.endpoint !== endpoint);
    persistStore();
    broadcastSse('state_updated', buildPublicState());
  }
  res.json({ ok: true, subscriberCount: store.subscriptions.length });
});

// Send a test Web Push to the caller's own device subscription
app.post('/api/push/test-self', async (req, res) => {
  const { subscription, lang } = req.body as {
    subscription?: StoredPushSubscription;
    lang?: VoiceLanguage;
  };
  if (
    !subscription ||
    typeof subscription.endpoint !== 'string' ||
    !subscription.endpoint.startsWith('https://') ||
    !subscription.keys?.p256dh ||
    !subscription.keys?.auth
  ) {
    res.status(400).json({ error: 'Enable notifications first to send a test push.' });
    return;
  }

  const safeLang: VoiceLanguage = isSafeLanguage(lang) ? lang : store.settings.defaultLanguage;
  const sampleText =
    DEFAULT_RULES.find((r) => r.id === 'iftar-5')?.messages[safeLang] ??
    'Test notification from Noor Alert Smart Ramadan Voice System.';

  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      JSON.stringify({
        title: 'Noor Alert · Test Notification',
        body: sampleText,
        tag: `self-test-${Date.now()}`,
        url: '/',
        alertType: 'iftar',
        lang: safeLang,
        isTest: true,
      }),
      { TTL: 60 }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message || 'Could not deliver test push.' });
  }
});

// --- PROTECTED ADMIN ENDPOINTS ---

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const incoming = req.body as Partial<VoiceSettings>;
  const nextTimezone =
    typeof incoming.timezone === 'string' && isValidTimeZone(incoming.timezone)
      ? incoming.timezone
      : store.settings.timezone;

  const nextVolume =
    typeof incoming.volume === 'number' && Number.isFinite(incoming.volume)
      ? Math.max(0, Math.min(1, incoming.volume))
      : store.settings.volume;

  const nextLang: VoiceLanguage = isSafeLanguage(incoming.defaultLanguage)
    ? incoming.defaultLanguage
    : store.settings.defaultLanguage;

  const nextVoice =
    incoming.geminiVoice && ['Kore', 'Charon', 'Fenrir', 'Puck', 'Zephyr'].includes(incoming.geminiVoice)
      ? incoming.geminiVoice
      : store.settings.geminiVoice;

  let nextRules = store.settings.rules;
  if (Array.isArray(incoming.rules) && incoming.rules.length > 0) {
    nextRules = incoming.rules
      .filter((r) => r && (r.eventType === 'sehri' || r.eventType === 'iftar'))
      .map((r) => ({
        id: String(r.id || `${r.eventType}-${r.minutesBefore}-${crypto.randomBytes(3).toString('hex')}`),
        eventType: r.eventType,
        minutesBefore: Math.max(0, Math.min(180, Math.round(Number(r.minutesBefore) || 0))),
        enabled: Boolean(r.enabled),
        label: String(r.label || '').trim().slice(0, 120) || `${r.minutesBefore} min before ${r.eventType}`,
        messages: {
          bn: String(r.messages?.bn ?? '').slice(0, 600),
          ar: String(r.messages?.ar ?? '').slice(0, 600),
          ur: String(r.messages?.ur ?? '').slice(0, 600),
          en: String(r.messages?.en ?? '').slice(0, 600),
        },
        audioFiles: typeof r.audioFiles === 'object' && r.audioFiles ? r.audioFiles : {},
        playAdhanAfter: Boolean(r.playAdhanAfter),
      }));
  }

  store.settings = {
    ...store.settings,
    locationName:
      typeof incoming.locationName === 'string' && incoming.locationName.trim()
        ? incoming.locationName.trim().slice(0, 120)
        : store.settings.locationName,
    timezone: nextTimezone,
    sehriAlertsEnabled:
      typeof incoming.sehriAlertsEnabled === 'boolean'
        ? incoming.sehriAlertsEnabled
        : store.settings.sehriAlertsEnabled,
    iftarAlertsEnabled:
      typeof incoming.iftarAlertsEnabled === 'boolean'
        ? incoming.iftarAlertsEnabled
        : store.settings.iftarAlertsEnabled,
    autoAdhanEnabled:
      typeof incoming.autoAdhanEnabled === 'boolean'
        ? incoming.autoAdhanEnabled
        : store.settings.autoAdhanEnabled,
    defaultLanguage: nextLang,
    volume: nextVolume,
    useGeminiTts:
      typeof incoming.useGeminiTts === 'boolean' ? incoming.useGeminiTts : store.settings.useGeminiTts,
    geminiVoice: nextVoice,
    adhanAudioFile:
      incoming.adhanAudioFile === null || typeof incoming.adhanAudioFile === 'string'
        ? incoming.adhanAudioFile
        : store.settings.adhanAudioFile,
    adhanAudioLabel:
      incoming.adhanAudioLabel === null || typeof incoming.adhanAudioLabel === 'string'
        ? incoming.adhanAudioLabel
        : store.settings.adhanAudioLabel,
    rules: nextRules,
  };

  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

app.put('/api/admin/timetable', requireAdmin, (req, res) => {
  const { entries } = req.body as { entries?: TimetableEntry[] };
  if (!Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({ error: 'Timetable entries array is required.' });
    return;
  }

  const sanitized: TimetableEntry[] = [];
  for (const row of entries) {
    if (!row || !isValidDateStr(row.date) || !isValidHHmm(row.sehriEnd) || !isValidHHmm(row.iftarTime)) {
      res.status(400).json({ error: `Invalid timetable entry for day ${row?.day ?? '?'}.` });
      return;
    }
    sanitized.push({
      day: Math.max(1, Math.min(31, Math.round(Number(row.day) || sanitized.length + 1))),
      date: row.date,
      sehriEnd: row.sehriEnd,
      iftarTime: row.iftarTime,
    });
  }

  store.timetable = sanitized.sort((a, b) => a.date.localeCompare(b.date));
  // Keep any existing approved daily prayer schedules in sync with edited Sehri/Iftar times
  for (const row of store.timetable) {
    if (store.dailyPrayerSchedules[row.date]) {
      store.dailyPrayerSchedules[row.date] = {
        ...store.dailyPrayerSchedules[row.date],
        sehriEnd: row.sehriEnd,
        iftarTime: row.iftarTime,
        updatedAt: new Date().toISOString(),
      };
    }
  }
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
  createBackupSnapshot('pre-timetable-update', session?.username || 'admin');
  persistStore();
  recordAdminActivity(
    'timetable_updated',
    session?.username || 'admin',
    req,
    `Updated Ramadan timetable (${store.timetable.length} days).`
  );
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Helper to sanitize a daily prayer schedule payload
function sanitizeDailyScheduleInput(
  dateStr: string,
  input: Partial<DailyPrayerSchedule>
): { schedule?: DailyPrayerSchedule; error?: string } {
  if (!isValidDateStr(dateStr)) {
    return { error: `Invalid date format "${dateStr}" (expected YYYY-MM-DD).` };
  }
  const base = getEffectiveDailyPrayerSchedule(dateStr);
  const prayerKeys: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const prayers = {} as Record<PrayerKey, PrayerWindowSchedule>;
  for (const key of prayerKeys) {
    const incoming = input.prayers?.[key];
    const start = String(incoming?.start ?? base.prayers[key].start).trim();
    const end = String(incoming?.end ?? base.prayers[key].end).trim();
    const rawIqamah = incoming?.iqamah !== undefined ? incoming.iqamah : base.prayers[key].iqamah;
    const iqamah =
      typeof rawIqamah === 'string' && rawIqamah.trim().length > 0 ? rawIqamah.trim() : null;
    prayers[key] = { start, end, iqamah };
  }

  const validation = validateDailyPrayerWindows(prayers);
  if (!validation.valid) {
    return { error: `${dateStr}: ${validation.errors.join(' ')}` };
  }

  const sehriEnd = String(input.sehriEnd ?? base.sehriEnd).trim();
  const iftarTime = String(input.iftarTime ?? base.iftarTime).trim();
  if (!isValidHHmm(sehriEnd) || !isValidHHmm(iftarTime)) {
    return { error: `${dateStr}: Sehri end and Iftar time must be valid HH:mm values.` };
  }

  const rawTaraweeh = input.taraweehTime !== undefined ? input.taraweehTime : base.taraweehTime;
  const taraweehTime =
    typeof rawTaraweeh === 'string' && rawTaraweeh.trim().length > 0 ? rawTaraweeh.trim() : null;
  if (taraweehTime && !isValidHHmm(taraweehTime)) {
    return { error: `${dateStr}: Taraweeh time must be a valid HH:mm value.` };
  }

  const sunrise =
    typeof input.sunrise === 'string' && isValidHHmm(input.sunrise.trim())
      ? input.sunrise.trim()
      : prayers.fajr.end;

  return {
    schedule: {
      date: dateStr,
      sehriEnd,
      iftarTime,
      sunrise,
      taraweehTime,
      prayers,
      source: 'approved',
      hijriOverride:
        typeof input.hijriOverride === 'string' && input.hijriOverride.trim()
          ? input.hijriOverride.trim().slice(0, 80)
          : undefined,
      bengaliOverride:
        typeof input.bengaliOverride === 'string' && input.bengaliOverride.trim()
          ? input.bengaliOverride.trim().slice(0, 80)
          : undefined,
      updatedAt: new Date().toISOString(),
    },
  };
}

function syncTimetableRow(schedule: DailyPrayerSchedule): void {
  const idx = store.timetable.findIndex((r) => r.date === schedule.date);
  if (idx >= 0) {
    store.timetable[idx] = {
      ...store.timetable[idx],
      sehriEnd: schedule.sehriEnd,
      iftarTime: schedule.iftarTime,
    };
  }
}

// Admin: Update prayer calculation settings, official location, timezone, format, Hijri/Bengali offsets, moon sighting, and countdown visibility
app.put('/api/admin/prayer-settings', requireAdmin, (req, res) => {
  const body = req.body as Partial<PrayerSettings>;
  const cur = store.prayerSettings;

  const lat =
    typeof body.latitude === 'number' && Number.isFinite(body.latitude)
      ? Math.max(-65, Math.min(65, body.latitude))
      : cur.latitude;
  const lng =
    typeof body.longitude === 'number' && Number.isFinite(body.longitude)
      ? Math.max(-180, Math.min(180, body.longitude))
      : cur.longitude;
  const timezone =
    typeof body.timezone === 'string' && isValidTimeZone(body.timezone.trim())
      ? body.timezone.trim()
      : cur.timezone || store.settings.timezone;
  const defaultTimeFormat: TimeFormat =
    body.defaultTimeFormat === '12h' || body.defaultTimeFormat === '24h'
      ? body.defaultTimeFormat
      : cur.defaultTimeFormat;
  const asrMadhhab: AsrMadhhab =
    body.asrMadhhab === 'standard' || body.asrMadhhab === 'hanafi'
      ? body.asrMadhhab
      : cur.asrMadhhab;
  const method: CalcMethod =
    body.method === 'karachi' ||
    body.method === 'mwl' ||
    body.method === 'isna' ||
    body.method === 'umm_al_qura'
      ? body.method
      : cur.method;
  const hijriMethod: HijriCalendarMethod =
    body.hijriMethod === 'local_moon_sighting' ||
    body.hijriMethod === 'islamic_umalqura' ||
    body.hijriMethod === 'islamic_civil'
      ? body.hijriMethod
      : cur.hijriMethod;
  const hijriOffsetDays =
    typeof body.hijriOffsetDays === 'number' && Number.isFinite(body.hijriOffsetDays)
      ? Math.max(-2, Math.min(2, Math.round(body.hijriOffsetDays)))
      : cur.hijriOffsetDays;
  const bengaliOffsetDays =
    typeof body.bengaliOffsetDays === 'number' && Number.isFinite(body.bengaliOffsetDays)
      ? Math.max(-2, Math.min(2, Math.round(body.bengaliOffsetDays)))
      : cur.bengaliOffsetDays;
  let officialRamadanStartDate = cur.officialRamadanStartDate;
  if (body.officialRamadanStartDate === null || body.officialRamadanStartDate === '') {
    officialRamadanStartDate = null;
  } else if (typeof body.officialRamadanStartDate === 'string') {
    const trimmed = body.officialRamadanStartDate.trim();
    if (!isValidDateStr(trimmed)) {
      res.status(400).json({ error: 'Official Ramadan start date must be in YYYY-MM-DD format.' });
      return;
    }
    officialRamadanStartDate = trimmed;
  }
  const moonSightingConfirmed =
    typeof body.moonSightingConfirmed === 'boolean'
      ? body.moonSightingConfirmed
      : cur.moonSightingConfirmed;
  let defaultTaraweehTime = cur.defaultTaraweehTime;
  if (body.defaultTaraweehTime === null || body.defaultTaraweehTime === '') {
    defaultTaraweehTime = null;
  } else if (typeof body.defaultTaraweehTime === 'string') {
    const trimmed = body.defaultTaraweehTime.trim();
    if (!isValidHHmm(trimmed)) {
      res.status(400).json({ error: 'Default Taraweeh time must be in HH:mm format.' });
      return;
    }
    defaultTaraweehTime = trimmed;
  }

  const countdowns: CountdownVisibility = {
    showTripleDate:
      typeof body.countdowns?.showTripleDate === 'boolean'
        ? body.countdowns.showTripleDate
        : cur.countdowns.showTripleDate,
    showPrayerCountdowns:
      typeof body.countdowns?.showPrayerCountdowns === 'boolean'
        ? body.countdowns.showPrayerCountdowns
        : cur.countdowns.showPrayerCountdowns,
    showSehriCountdown:
      typeof body.countdowns?.showSehriCountdown === 'boolean'
        ? body.countdowns.showSehriCountdown
        : cur.countdowns.showSehriCountdown,
    showIftarCountdown:
      typeof body.countdowns?.showIftarCountdown === 'boolean'
        ? body.countdowns.showIftarCountdown
        : cur.countdowns.showIftarCountdown,
    showTaraweehCountdown:
      typeof body.countdowns?.showTaraweehCountdown === 'boolean'
        ? body.countdowns.showTaraweehCountdown
        : cur.countdowns.showTaraweehCountdown,
  };

  const cleanField = (val: unknown, fallback: string, max = 60) =>
    typeof val === 'string' && val.trim() ? val.trim().slice(0, max) : fallback;

  const country = cleanField(body.country, cur.country);
  const state = cleanField(body.state, cur.state);
  const district = cleanField(body.district, cur.district);
  const city = cleanField(body.city, cur.city);
  const area = cleanField(body.area, cur.area, 80);

  store.prayerSettings = {
    country,
    state,
    district,
    city,
    area,
    latitude: lat,
    longitude: lng,
    locationLabel: cleanField(body.locationLabel, `${city} (${area})`, 90),
    timezone,
    defaultTimeFormat,
    asrMadhhab,
    method,
    hijriMethod,
    hijriOffsetDays,
    bengaliOffsetDays,
    moonSightingConfirmed,
    officialRamadanStartDate,
    moonSightingNote:
      typeof body.moonSightingNote === 'string'
        ? body.moonSightingNote.trim().slice(0, 200)
        : cur.moonSightingNote,
    moonSightingConfirmedAt: moonSightingConfirmed
      ? cur.moonSightingConfirmedAt || new Date().toISOString()
      : null,
    moonSightingApprovedBy:
      typeof body.moonSightingApprovedBy === 'string'
        ? body.moonSightingApprovedBy.trim().slice(0, 80)
        : cur.moonSightingApprovedBy,
    defaultTaraweehTime,
    countdowns,
  };

  // Keep voice scheduler timezone synchronized with official madrasa timezone
  store.settings.timezone = timezone;

  persistStore();
  const nextState = buildPublicState();
  broadcastSse('state_updated', nextState);
  res.json(nextState);
});

// Admin: Confirm & Publish Local Moon Sighting decision (official priority over global calculation)
app.post('/api/admin/moon-sighting/confirm', requireAdmin, async (req, res) => {
  const { officialRamadanStartDate, hijriOffsetDays, approvedBy, note, broadcastNotice } =
    req.body as {
      officialRamadanStartDate?: string;
      hijriOffsetDays?: number;
      approvedBy?: string;
      note?: string;
      broadcastNotice?: boolean;
    };

  if (officialRamadanStartDate && !isValidDateStr(officialRamadanStartDate.trim())) {
    res.status(400).json({ error: 'Official Ramadan start date must be YYYY-MM-DD.' });
    return;
  }

  const safeOffset =
    typeof hijriOffsetDays === 'number' && Number.isFinite(hijriOffsetDays)
      ? Math.max(-2, Math.min(2, Math.round(hijriOffsetDays)))
      : store.prayerSettings.hijriOffsetDays;

  store.prayerSettings = {
    ...store.prayerSettings,
    hijriMethod: 'local_moon_sighting',
    moonSightingConfirmed: true,
    officialRamadanStartDate: officialRamadanStartDate?.trim() || store.prayerSettings.officialRamadanStartDate,
    hijriOffsetDays: safeOffset,
    moonSightingApprovedBy: (approvedBy || 'Madrasa Hilal Committee').trim().slice(0, 80),
    moonSightingNote: (note || '').trim().slice(0, 200),
    moonSightingConfirmedAt: new Date().toISOString(),
  };

  if (broadcastNotice) {
    const startLabel = store.prayerSettings.officialRamadanStartDate
      ? `Official 1st Ramadan starts on ${store.prayerSettings.officialRamadanStartDate}.`
      : `Hijri adjustment set to ${safeOffset >= 0 ? '+' : ''}${safeOffset} day(s).`;
    const notice: MadrasaNotice = {
      id: `notice-moon-${Date.now()}`,
      title: 'Official Moon Sighting Confirmed',
      body: `${startLabel}${store.prayerSettings.moonSightingNote ? ` ${store.prayerSettings.moonSightingNote}` : ''} Approved by ${store.prayerSettings.moonSightingApprovedBy}.`,
      category: 'announcement',
      pinned: true,
      createdAt: new Date().toISOString(),
      pushSent: 0,
    };
    const pushRes = await sendWebPushToAll({
      title: `${store.pwaConfig.shortName} · ${notice.title}`,
      body: notice.body,
      tag: notice.id,
      url: '/#notices',
      alertType: 'announcement',
    });
    notice.pushSent = pushRes.sent;
    store.notices.unshift(notice);
  }

  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Admin: Save approved daily prayer schedule for a specific date
app.put('/api/admin/prayer-schedule/:date', requireAdmin, (req, res) => {
  const dateStr = String(req.params.date || '');
  const result = sanitizeDailyScheduleInput(dateStr, (req.body ?? {}) as Partial<DailyPrayerSchedule>);
  if (result.error || !result.schedule) {
    res.status(400).json({ error: result.error || 'Invalid daily prayer schedule.' });
    return;
  }
  store.dailyPrayerSchedules[dateStr] = result.schedule;
  syncTimetableRow(result.schedule);
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Admin: Revert a specific date back to astronomical estimated calculation
app.delete('/api/admin/prayer-schedule/:date', requireAdmin, (req, res) => {
  const dateStr = String(req.params.date || '');
  if (!isValidDateStr(dateStr)) {
    res.status(400).json({ error: 'Invalid date format (expected YYYY-MM-DD).' });
    return;
  }
  delete store.dailyPrayerSchedules[dateStr];
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Admin: Copy a source date's schedule across a date range (max 31 days)
app.post('/api/admin/prayer-schedule/copy', requireAdmin, (req, res) => {
  const { sourceDate, fromDate, toDate } = req.body as {
    sourceDate?: string;
    fromDate?: string;
    toDate?: string;
  };
  if (!sourceDate || !fromDate || !toDate || !isValidDateStr(sourceDate) || !isValidDateStr(fromDate) || !isValidDateStr(toDate)) {
    res.status(400).json({ error: 'Valid sourceDate, fromDate, and toDate (YYYY-MM-DD) are required.' });
    return;
  }
  if (fromDate > toDate) {
    res.status(400).json({ error: 'Start date must be on or before end date.' });
    return;
  }
  const source = getEffectiveDailyPrayerSchedule(sourceDate);
  let cursor = fromDate;
  let copied = 0;
  while (cursor <= toDate && copied < 31) {
    const cloned: DailyPrayerSchedule = {
      ...structuredClone(source),
      date: cursor,
      source: 'approved',
      hijriOverride: undefined,
      bengaliOverride: undefined,
      updatedAt: new Date().toISOString(),
    };
    store.dailyPrayerSchedules[cursor] = cloned;
    syncTimetableRow(cloned);
    cursor = addDaysToDateString(cursor, 1);
    copied++;
  }
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ copied, state });
});

// Admin: Bulk upload daily prayer schedules (atomic validation before saving)
app.post('/api/admin/prayer-schedule/bulk', requireAdmin, (req, res) => {
  const { rows } = req.body as { rows?: Partial<DailyPrayerSchedule>[] };
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'Provide a non-empty array of daily schedule rows.' });
    return;
  }
  if (rows.length > 62) {
    res.status(400).json({ error: 'Bulk upload supports up to 62 days at a time.' });
    return;
  }
  const validated: DailyPrayerSchedule[] = [];
  const errors: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const dateStr = String(r?.date || '').trim();
    const resItem = sanitizeDailyScheduleInput(dateStr, r ?? {});
    if (resItem.error || !resItem.schedule) {
      errors.push(`Row ${i + 1}: ${resItem.error || 'Invalid schedule'}`);
    } else {
      validated.push(resItem.schedule);
    }
  }
  if (errors.length > 0) {
    res.status(400).json({ error: errors.slice(0, 5).join(' | '), errors });
    return;
  }
  for (const sched of validated) {
    store.dailyPrayerSchedules[sched.date] = sched;
    syncTimetableRow(sched);
  }
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ imported: validated.length, state });
});

app.put('/api/admin/overrides/:date', requireAdmin, (req, res) => {
  const dateStr = String(req.params.date || '');
  if (!isValidDateStr(dateStr)) {
    res.status(400).json({ error: 'Invalid date format (expected YYYY-MM-DD).' });
    return;
  }
  const body = req.body as Partial<DateOverride>;
  store.settings.dateOverrides[dateStr] = {
    date: dateStr,
    enabled: body.enabled !== false,
    language: isSafeLanguage(body.language) ? body.language : undefined,
    sehriEnabled: typeof body.sehriEnabled === 'boolean' ? body.sehriEnabled : undefined,
    iftarEnabled: typeof body.iftarEnabled === 'boolean' ? body.iftarEnabled : undefined,
    autoAdhanEnabled: typeof body.autoAdhanEnabled === 'boolean' ? body.autoAdhanEnabled : undefined,
    note: typeof body.note === 'string' ? body.note.slice(0, 200) : undefined,
    customRules: Array.isArray(body.customRules) ? body.customRules : undefined,
  };
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

app.delete('/api/admin/overrides/:date', requireAdmin, (req, res) => {
  const dateStr = String(req.params.date || '');
  if (store.settings.dateOverrides[dateStr]) {
    delete store.settings.dateOverrides[dateStr];
    persistStore();
    const state = buildPublicState();
    broadcastSse('state_updated', state);
    res.json(state);
    return;
  }
  res.json(buildPublicState());
});

// Upload custom MP3/WAV audio file (for Adhan or specific announcement rule)
app.post('/api/admin/audio/upload', requireAdmin, upload.single('audio'), (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No audio file uploaded.' });
    return;
  }
  const purpose = req.body?.purpose === 'adhan' ? 'adhan' : 'announcement';
  const meta: UploadedAudioMeta = {
    filename: file.filename,
    originalName: path.basename(file.originalname || file.filename).slice(0, 120),
    mimeType: file.mimetype || 'audio/mpeg',
    size: file.size,
    uploadedAt: new Date().toISOString(),
    purpose,
    url: `/api/audio/file/${encodeURIComponent(file.filename)}`,
  };
  store.audioLibrary.unshift(meta);

  if (purpose === 'adhan') {
    store.settings.adhanAudioFile = meta.filename;
    store.settings.adhanAudioLabel = meta.originalName;
  } else if (req.body?.ruleId && isSafeLanguage(req.body?.lang)) {
    const rule = store.settings.rules.find((r) => r.id === req.body.ruleId);
    if (rule) {
      rule.audioFiles[req.body.lang as VoiceLanguage] = meta.filename;
    }
  }

  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
  recordAdminActivity(
    'settings_updated',
    session?.username || 'admin',
    req,
    `Uploaded ${purpose} audio file: ${meta.originalName}.`
  );
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ uploaded: meta, state });
});

app.delete('/api/admin/audio/:filename', requireAdmin, (req, res) => {
  const clean = path.basename(String(req.params.filename || ''));
  const resolved = path.resolve(UPLOAD_DIR, clean);
  if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  store.audioLibrary = store.audioLibrary.filter((a) => a.filename !== clean);
  if (store.settings.adhanAudioFile === clean) {
    store.settings.adhanAudioFile = null;
    store.settings.adhanAudioLabel = null;
  }
  for (const rule of store.settings.rules) {
    for (const lang of ['bn', 'ar', 'ur', 'en'] as VoiceLanguage[]) {
      if (rule.audioFiles[lang] === clean) {
        delete rule.audioFiles[lang];
      }
    }
  }
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
  recordAdminActivity('settings_updated', session?.username || 'admin', req, `Deleted audio file: ${clean}.`, 'warn');
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Broadcast manual test announcement to all connected listeners + Web Push subscribers
app.post('/api/admin/test-broadcast', requireAdmin, async (req, res) => {
  const { ruleId, lang, customText, playAdhan } = req.body as {
    ruleId?: string;
    lang?: VoiceLanguage;
    customText?: string;
    playAdhan?: boolean;
  };
  const safeLang: VoiceLanguage = isSafeLanguage(lang) ? lang : store.settings.defaultLanguage;
  const matchedRule = store.settings.rules.find((r) => r.id === ruleId);
  const text =
    (typeof customText === 'string' && customText.trim()) ||
    matchedRule?.messages[safeLang] ||
    DEFAULT_RULES[1].messages[safeLang];

  const uploadedUrl = matchedRule
    ? getSafeAudioUrl(matchedRule.audioFiles[safeLang] || matchedRule.audioFiles.en)
    : null;

  const syntheticAlert: ScheduledAlertInstance = {
    key: `manual-test-${Date.now()}`,
    date: formatDateInZone(Date.now(), store.settings.timezone),
    ramadanDay: 0,
    ruleId: matchedRule?.id || 'manual-test',
    eventType: matchedRule?.eventType || 'iftar',
    minutesBefore: matchedRule?.minutesBefore ?? 0,
    targetTimeHHmm: formatHHmmInZone(Date.now(), store.settings.timezone),
    fireTimeHHmm: formatHHmmInZone(Date.now(), store.settings.timezone),
    fireTimestamp: Date.now(),
    language: safeLang,
    text,
    audioUrl: uploadedUrl,
    audioSource: uploadedUrl ? 'upload' : 'tts',
    playAdhanAfter: Boolean(playAdhan ?? matchedRule?.playAdhanAfter),
    adhanUrl: getSafeAudioUrl(store.settings.adhanAudioFile),
    fired: true,
    isOverride: false,
    label: 'Manual test broadcast',
  };

  await triggerScheduledAlert(syntheticAlert, 'manual_test');
  res.json({ ok: true, alert: syntheticAlert });
});

// Clear fired history deduplication for today (useful when testing schedule edits)
app.post('/api/admin/reset-today-locks', requireAdmin, (_req, res) => {
  const today = formatDateInZone(Date.now(), store.settings.timezone);
  store.firedKeys = store.firedKeys.filter((k) => !k.startsWith(`${today}|`));
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Update PWA manifest branding, colors, install prompt toggle, and push categories
app.put('/api/admin/pwa', requireAdmin, (req, res) => {
  const body = req.body as Partial<PwaConfig>;
  const cur = store.pwaConfig;
  const nextCategories: Record<PushCategory, boolean> = {
    sehri:
      typeof body.pushCategories?.sehri === 'boolean'
        ? body.pushCategories.sehri
        : cur.pushCategories.sehri,
    iftar:
      typeof body.pushCategories?.iftar === 'boolean'
        ? body.pushCategories.iftar
        : cur.pushCategories.iftar,
    prayer:
      typeof body.pushCategories?.prayer === 'boolean'
        ? body.pushCategories.prayer
        : cur.pushCategories.prayer,
    notice:
      typeof body.pushCategories?.notice === 'boolean'
        ? body.pushCategories.notice
        : cur.pushCategories.notice,
    announcement:
      typeof body.pushCategories?.announcement === 'boolean'
        ? body.pushCategories.announcement
        : cur.pushCategories.announcement,
  };

  store.pwaConfig = {
    ...cur,
    appName:
      typeof body.appName === 'string' && body.appName.trim()
        ? body.appName.trim().slice(0, 60)
        : cur.appName,
    shortName:
      typeof body.shortName === 'string' && body.shortName.trim()
        ? body.shortName.trim().slice(0, 12)
        : cur.shortName,
    description:
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 260)
        : cur.description,
    themeColor: isSafeHexColor(body.themeColor) ? body.themeColor.trim() : cur.themeColor,
    backgroundColor: isSafeHexColor(body.backgroundColor)
      ? body.backgroundColor.trim()
      : cur.backgroundColor,
    installPromptEnabled:
      typeof body.installPromptEnabled === 'boolean'
        ? body.installPromptEnabled
        : cur.installPromptEnabled,
    pushCategories: nextCategories,
  };

  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Upload custom PWA app logo/icon
app.post('/api/admin/pwa/icon', requireAdmin, iconUpload.single('icon'), (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No icon image uploaded.' });
    return;
  }
  const previous = store.pwaConfig.customIconFile;
  if (previous) {
    const prevResolved = path.resolve(ICON_DIR, path.basename(previous));
    if (prevResolved.startsWith(ICON_DIR + path.sep) && fs.existsSync(prevResolved)) {
      fs.unlinkSync(prevResolved);
    }
  }
  store.pwaConfig.customIconFile = file.filename;
  store.pwaConfig.customIconUrl = `/api/pwa/icon/${encodeURIComponent(file.filename)}`;
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ iconUrl: store.pwaConfig.customIconUrl, state });
});

app.delete('/api/admin/pwa/icon', requireAdmin, (_req, res) => {
  const previous = store.pwaConfig.customIconFile;
  if (previous) {
    const prevResolved = path.resolve(ICON_DIR, path.basename(previous));
    if (prevResolved.startsWith(ICON_DIR + path.sep) && fs.existsSync(prevResolved)) {
      fs.unlinkSync(prevResolved);
    }
  }
  store.pwaConfig.customIconFile = null;
  store.pwaConfig.customIconUrl = null;
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

// Publish an app update (bumps version + notifies open PWAs to refresh)
app.post('/api/admin/pwa/publish-update', requireAdmin, (req, res) => {
  const { releaseNote } = req.body as { releaseNote?: string };
  const parts = (store.pwaConfig.appVersion || '1.0.0').split('.').map((n) => Number(n) || 0);
  const nextVer = `${parts[0]}.${parts[1]}.${(parts[2] ?? 0) + 1}`;
  store.pwaConfig.appVersion = nextVer;
  store.pwaConfig.releaseNote =
    typeof releaseNote === 'string' && releaseNote.trim()
      ? releaseNote.trim().slice(0, 200)
      : 'Updated timetable, notices, and portal improvements.';
  store.pwaConfig.lastPublishedAt = new Date().toISOString();
  persistStore();
  const state = buildPublicState();
  broadcastSse('pwa_update_available', {
    version: nextVer,
    releaseNote: store.pwaConfig.releaseNote,
  });
  broadcastSse('state_updated', state);
  res.json(state);
});

// Madrasa Notices & Announcements CRUD + Push broadcast
app.post('/api/admin/notices', requireAdmin, async (req, res) => {
  const { title, body, category, pinned, sendPush } = req.body as {
    title?: string;
    body?: string;
    category?: 'notice' | 'announcement' | 'prayer';
    pinned?: boolean;
    sendPush?: boolean;
  };
  if (typeof title !== 'string' || !title.trim() || typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Notice title and message are required.' });
    return;
  }
  const safeCat =
    category === 'announcement' || category === 'prayer' ? category : 'notice';
  const notice: MadrasaNotice = {
    id: `notice-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    title: title.trim().slice(0, 120),
    body: body.trim().slice(0, 800),
    category: safeCat,
    pinned: Boolean(pinned),
    createdAt: new Date().toISOString(),
    pushSent: 0,
  };

  if (sendPush && store.pwaConfig.pushCategories[safeCat] !== false) {
    const pushRes = await sendWebPushToAll({
      title: `${store.pwaConfig.shortName} · ${notice.title}`,
      body: notice.body,
      tag: notice.id,
      url: '/#notices',
      alertType: safeCat,
    });
    notice.pushSent = pushRes.sent;
    store.firedHistory.unshift({
      key: notice.id,
      firedAt: new Date().toISOString(),
      date: formatDateInZone(Date.now(), store.settings.timezone),
      eventType: safeCat,
      minutesBefore: 0,
      language: store.settings.defaultLanguage,
      text: `${notice.title} — ${notice.body}`,
      pushSent: pushRes.sent,
      pushFailed: pushRes.failed,
      source: 'manual_test',
    });
  }

  store.notices.unshift(notice);
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
  recordAdminActivity('notice_created', session?.username || 'admin', req, `Published notice: ${notice.title}`);
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ notice, state });
});

app.put('/api/admin/notices/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const idx = store.notices.findIndex((n) => n.id === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  const body = req.body as Partial<MadrasaNotice>;
  store.notices[idx] = {
    ...store.notices[idx],
    title:
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : store.notices[idx].title,
    body:
      typeof body.body === 'string' && body.body.trim()
        ? body.body.trim().slice(0, 800)
        : store.notices[idx].body,
    pinned: typeof body.pinned === 'boolean' ? body.pinned : store.notices[idx].pinned,
    category:
      body.category === 'notice' || body.category === 'announcement' || body.category === 'prayer'
        ? body.category
        : store.notices[idx].category,
  };
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

app.delete('/api/admin/notices/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const removed = store.notices.find((n) => n.id === id);
  store.notices = store.notices.filter((n) => n.id !== id);
  const session = (req as Request & { adminSession?: AdminSessionRecord }).adminSession;
  if (removed) {
    recordAdminActivity('notice_deleted', session?.username || 'admin', req, `Deleted notice: ${removed.title}`, 'warn');
  }
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json(state);
});

app.post('/api/admin/notices/:id/push', requireAdmin, async (req, res) => {
  const id = String(req.params.id || '');
  const notice = store.notices.find((n) => n.id === id);
  if (!notice) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  const pushRes = await sendWebPushToAll({
    title: `${store.pwaConfig.shortName} · ${notice.title}`,
    body: notice.body,
    tag: `${notice.id}-${Date.now()}`,
    url: '/#notices',
    alertType: notice.category,
  });
  notice.pushSent = (notice.pushSent ?? 0) + pushRes.sent;
  persistStore();
  const state = buildPublicState();
  broadcastSse('state_updated', state);
  res.json({ sent: pushRes.sent, failed: pushRes.failed, state });
});

// Handle multer / JSON errors cleanly
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err.message);
  res.status(400).json({ error: err.message || 'Bad request.' });
});

async function startServer() {
  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // In Vite 8 middlewareMode with HMR disabled, /@vite/client is still injected
    // and attempts a WebSocket connection to port 24678, which fails behind HTTPS proxies.
    // Skip only the HMR socket connect while keeping CSS/style injection helpers intact.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Noor Alert server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
