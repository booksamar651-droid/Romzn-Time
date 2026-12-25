import type {
  AsrMadhhab,
  CalcMethod,
  PrayerKey,
  PrayerWindowSchedule,
} from '../types';

export interface CalcParams {
  latitude: number;
  longitude: number;
  timezone: string;
  asrMadhhab: AsrMadhhab;
  method: CalcMethod;
  taraweehDefault?: string | null;
}

const METHOD_ANGLES: Record<CalcMethod, { fajr: number; isha: number | '90m' }> = {
  karachi: { fajr: 18, isha: 18 },
  mwl: { fajr: 18, isha: 17 },
  isna: { fajr: 15, isha: 15 },
  umm_al_qura: { fajr: 18.5, isha: '90m' },
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function dsin(d: number) { return Math.sin(d * DEG2RAD); }
function dcos(d: number) { return Math.cos(d * DEG2RAD); }
function dtan(d: number) { return Math.tan(d * DEG2RAD); }
function darccos(x: number) { return Math.acos(Math.max(-1, Math.min(1, x))) * RAD2DEG; }
function darccot(x: number) { return Math.atan(1 / x) * RAD2DEG; }
function darctan2(y: number, x: number) { return Math.atan2(y, x) * RAD2DEG; }

function fixAngle(a: number): number {
  return a - 360 * Math.floor(a / 360);
}

function fixHour(h: number): number {
  return h - 24 * Math.floor(h / 24);
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(darctan2(dcos(e) * dsin(L), dcos(L)) / 15);
  const decl = Math.asin(dsin(e) * dsin(L)) * RAD2DEG;
  const eqt = q / 15 - RA;
  return { decl, eqt };
}

function getTimezoneOffsetHours(dateStr: string, timeZone: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const noonUtc = Date.UTC(y, m - 1, d, 12, 0, 0);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(noonUtc));
  const val = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const h = val('hour') === 24 ? 0 : val('hour');
  const asUtc = Date.UTC(val('year'), val('month') - 1, val('day'), h, val('minute'), 0);
  return (asUtc - noonUtc) / (3600 * 1000);
}

function hoursToHHmm(hours: number): string {
  const totalMin = Math.round(fixHour(hours) * 60) % 1440;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToHHmm(mins: number): string {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

/**
 * Converts a local calendar date (YYYY-MM-DD) + HH:mm in a specific IANA timezone to epoch ms.
 */
export function localToEpochMs(dateStr: string, hhmm: string, timeZone: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const offsetMs = (epoch: number) => {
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
    const v = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const h = v('hour') === 24 ? 0 : v('hour');
    return Date.UTC(v('year'), v('month') - 1, v('day'), h, v('minute'), v('second')) - epoch;
  };

  const pass1 = utcGuess - offsetMs(utcGuess);
  return utcGuess - offsetMs(pass1);
}

export function addDaysToIso(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

/**
 * Computes astronomically accurate daily prayer start & end windows,
 * Sehri end, and Iftar time for any date and location.
 * Uses Hanafi Asr shadow factor (2) by default.
 */
export function calculateDailyPrayerSchedule(
  dateStr: string,
  params: CalcParams
): {
  sehriEnd: string;
  iftarTime: string;
  sunrise: string;
  taraweehTime: string | null;
  prayers: Record<PrayerKey, PrayerWindowSchedule>;
} {
  const [year, month, day] = dateStr.split('-').map(Number);
  const tzOffset = getTimezoneOffsetHours(dateStr, params.timezone);
  const jdBase = julianDate(year, month, day) - params.longitude / (15 * 24);
  const angles = METHOD_ANGLES[params.method] ?? METHOD_ANGLES.karachi;

  const hourAngleForAlt = (altDeg: number, dayFraction: number): number => {
    const { decl } = sunPosition(jdBase + dayFraction);
    const cosH =
      (-dsin(altDeg) - dsin(decl) * dsin(params.latitude)) /
      (dcos(decl) * dcos(params.latitude));
    return darccos(cosH) / 15;
  };

  const solarNoon = (dayFraction: number): number => {
    const { eqt } = sunPosition(jdBase + dayFraction);
    return fixHour(12 - eqt);
  };

  // Standard solar altitude iterations (UTC local meridian converted with tzOffset - lng/15)
  const shift = tzOffset - params.longitude / 15;

  const fajrHa = hourAngleForAlt(angles.fajr, 5 / 24);
  const sunriseHa = hourAngleForAlt(0.833, 6 / 24);
  const dhuhrMid = solarNoon(12 / 24);
  const sunsetHa = hourAngleForAlt(0.833, 18 / 24);

  const asrFactor = params.asrMadhhab === 'hanafi' ? 2 : 1;
  const asrDecl = sunPosition(jdBase + 13 / 24).decl;
  const asrAlt = -darccot(asrFactor + dtan(Math.abs(params.latitude - asrDecl)));
  const asrHa = hourAngleForAlt(asrAlt, 13 / 24);

  const fajrStartH = solarNoon(5 / 24) - fajrHa + shift;
  const sunriseH = solarNoon(6 / 24) - sunriseHa + shift;
  const dhuhrStartH = dhuhrMid + shift + 2 / 60; // +2 min Zawal safety buffer
  const asrStartH = solarNoon(13 / 24) + asrHa + shift;
  const maghribStartH = solarNoon(18 / 24) + sunsetHa + shift;

  let ishaStartH: number;
  if (angles.isha === '90m') {
    ishaStartH = maghribStartH + 1.5;
  } else {
    const ishaHa = hourAngleForAlt(angles.isha, 19 / 24);
    ishaStartH = solarNoon(19 / 24) + ishaHa + shift;
  }

  const fajrStart = hoursToHHmm(fajrStartH);
  const sunrise = hoursToHHmm(sunriseH);
  const dhuhrStart = hoursToHHmm(dhuhrStartH);
  const asrStart = hoursToHHmm(asrStartH);
  const maghribStart = hoursToHHmm(maghribStartH);
  const ishaStart = hoursToHHmm(ishaStartH);

  // Sehri ends 2 minutes before Fajr start as a precautionary buffer
  const sehriEnd = minutesToHHmm(hhmmToMinutes(fajrStart) - 2);
  const iftarTime = maghribStart;

  const taraweehTime =
    params.taraweehDefault ?? minutesToHHmm(hhmmToMinutes(ishaStart) + 30);

  return {
    sehriEnd,
    iftarTime,
    sunrise,
    taraweehTime,
    prayers: {
      fajr: { start: fajrStart, end: sunrise, iqamah: minutesToHHmm(hhmmToMinutes(fajrStart) + 20) },
      dhuhr: { start: dhuhrStart, end: asrStart, iqamah: '13:15' },
      asr: { start: asrStart, end: maghribStart, iqamah: minutesToHHmm(hhmmToMinutes(asrStart) + 15) },
      maghrib: { start: maghribStart, end: ishaStart, iqamah: minutesToHHmm(hhmmToMinutes(maghribStart) + 5) },
      isha: { start: ishaStart, end: fajrStart, iqamah: minutesToHHmm(hhmmToMinutes(ishaStart) + 20) },
    },
  };
}

export interface ScheduleValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates strict chronological order for daily prayer start/end windows,
 * correctly supporting Isha crossing midnight into the next day's Fajr start.
 */
export function validateDailyPrayerWindows(
  prayers: Record<PrayerKey, PrayerWindowSchedule>
): ScheduleValidationResult {
  const errors: string[] = [];
  const hhmmRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const order: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

  for (const key of order) {
    const p = prayers[key];
    if (!p || !hhmmRe.test(p.start) || !hhmmRe.test(p.end)) {
      errors.push(`${key.toUpperCase()} start and end times must be in HH:mm format.`);
    }
    if (p?.iqamah && !hhmmRe.test(p.iqamah)) {
      errors.push(`${key.toUpperCase()} Iqamah time must be in HH:mm format.`);
    }
  }
  if (errors.length > 0) return { valid: false, errors };

  const fS = hhmmToMinutes(prayers.fajr.start);
  const fE = hhmmToMinutes(prayers.fajr.end);
  const dS = hhmmToMinutes(prayers.dhuhr.start);
  const dE = hhmmToMinutes(prayers.dhuhr.end);
  const aS = hhmmToMinutes(prayers.asr.start);
  const aE = hhmmToMinutes(prayers.asr.end);
  const mS = hhmmToMinutes(prayers.maghrib.start);
  const mE = hhmmToMinutes(prayers.maghrib.end);
  const iS = hhmmToMinutes(prayers.isha.start);
  const iE = hhmmToMinutes(prayers.isha.end);

  if (fE <= fS) errors.push('Fajr end (sunrise) must be after Fajr start.');
  if (dS <= fE) errors.push('Dhuhr start must be after Fajr end.');
  if (dE <= dS) errors.push('Dhuhr end must be after Dhuhr start.');
  if (aS < dS || aS > aE) errors.push('Asr start must be between Dhuhr start and Asr end.');
  if (aE <= aS) errors.push('Asr end must be after Asr start.');
  if (mS < aS) errors.push('Maghrib start must be after Asr start.');
  if (mE <= mS) errors.push('Maghrib end must be after Maghrib start.');
  if (iS < mS) errors.push('Isha start must be after Maghrib start.');

  // Isha end may cross midnight (e.g., iS = 19:20, iE = 04:55 next day)
  const ishaEndLinear = iE <= iS ? iE + 1440 : iE;
  if (ishaEndLinear - iS < 60 || ishaEndLinear - iS > 12 * 60) {
    errors.push('Isha end must follow Isha start (crossing midnight up to next Fajr is supported).');
  }

  return { valid: errors.length === 0, errors };
}

export interface LivePrayerStatus {
  currentKey: PrayerKey | null;
  currentLabel: string;
  currentStartMs: number;
  currentEndMs: number;
  elapsedMs: number;
  remainingMs: number;
  nextKey: PrayerKey;
  nextLabel: string;
  nextStartMs: number;
  nextStartHHmm: string;
  untilNextMs: number;
  isBetweenPeriods: boolean;
}

const PRAYER_NAMES: Record<PrayerKey, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

/**
 * Evaluates exact current/next prayer period timestamps across midnight boundaries.
 */
export function computeLivePrayerStatus(
  nowMs: number,
  todayDate: string,
  todayPrayers: Record<PrayerKey, PrayerWindowSchedule>,
  tomorrowFajrStart: string,
  yesterdayIsha: PrayerWindowSchedule,
  timeZone: string
): LivePrayerStatus {
  const yesterdayDate = addDaysToIso(todayDate, -1);
  const tomorrowDate = addDaysToIso(todayDate, 1);

  const buildWindow = (
    dateStr: string,
    key: PrayerKey,
    w: PrayerWindowSchedule
  ): { key: PrayerKey; startMs: number; endMs: number; startHHmm: string } => {
    const startMs = localToEpochMs(dateStr, w.start, timeZone);
    let endMs = localToEpochMs(dateStr, w.end, timeZone);
    if (endMs <= startMs) {
      endMs = localToEpochMs(addDaysToIso(dateStr, 1), w.end, timeZone);
    }
    return { key, startMs, endMs, startHHmm: w.start };
  };

  const windows = [
    buildWindow(yesterdayDate, 'isha', yesterdayIsha),
    buildWindow(todayDate, 'fajr', todayPrayers.fajr),
    buildWindow(todayDate, 'dhuhr', todayPrayers.dhuhr),
    buildWindow(todayDate, 'asr', todayPrayers.asr),
    buildWindow(todayDate, 'maghrib', todayPrayers.maghrib),
    buildWindow(todayDate, 'isha', todayPrayers.isha),
    {
      key: 'fajr' as PrayerKey,
      startMs: localToEpochMs(tomorrowDate, tomorrowFajrStart, timeZone),
      endMs: localToEpochMs(tomorrowDate, todayPrayers.fajr.end, timeZone),
      startHHmm: tomorrowFajrStart,
    },
  ];

  // Check if currently inside an active prayer window
  for (let i = 0; i < windows.length - 1; i++) {
    const w = windows[i];
    if (nowMs >= w.startMs && nowMs < w.endMs) {
      const next = windows[i + 1];
      return {
        currentKey: w.key,
        currentLabel: PRAYER_NAMES[w.key],
        currentStartMs: w.startMs,
        currentEndMs: w.endMs,
        elapsedMs: Math.max(0, nowMs - w.startMs),
        remainingMs: Math.max(0, w.endMs - nowMs),
        nextKey: next.key,
        nextLabel: PRAYER_NAMES[next.key],
        nextStartMs: next.startMs,
        nextStartHHmm: next.startHHmm,
        untilNextMs: Math.max(0, next.startMs - nowMs),
        isBetweenPeriods: false,
      };
    }
  }

  // Otherwise between periods (e.g., Duha / post-sunrise before Dhuhr)
  for (let i = 0; i < windows.length - 1; i++) {
    const prev = windows[i];
    const next = windows[i + 1];
    if (nowMs >= prev.endMs && nowMs < next.startMs) {
      return {
        currentKey: null,
        currentLabel: prev.key === 'fajr' ? 'Ishraq / Duha' : 'Interval',
        currentStartMs: prev.endMs,
        currentEndMs: next.startMs,
        elapsedMs: Math.max(0, nowMs - prev.endMs),
        remainingMs: Math.max(0, next.startMs - nowMs),
        nextKey: next.key,
        nextLabel: PRAYER_NAMES[next.key],
        nextStartMs: next.startMs,
        nextStartHHmm: next.startHHmm,
        untilNextMs: Math.max(0, next.startMs - nowMs),
        isBetweenPeriods: true,
      };
    }
  }

  const fallback = windows[windows.length - 1];
  return {
    currentKey: 'isha',
    currentLabel: 'Isha',
    currentStartMs: nowMs,
    currentEndMs: fallback.startMs,
    elapsedMs: 0,
    remainingMs: Math.max(0, fallback.startMs - nowMs),
    nextKey: fallback.key,
    nextLabel: PRAYER_NAMES[fallback.key],
    nextStartMs: fallback.startMs,
    nextStartHHmm: fallback.startHHmm,
    untilNextMs: Math.max(0, fallback.startMs - nowMs),
    isBetweenPeriods: false,
  };
}
