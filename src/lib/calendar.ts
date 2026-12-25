import type { HijriCalendarMethod, TimeFormat, VoiceLanguage } from '../types';

export interface PrayerWindow {
  key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  label: string;
  bengaliLabel: string;
  timeHHmm: string;
  startMinutes: number;
}

const BN_MONTHS: Record<VoiceLanguage, string[]> = {
  bn: ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'],
  en: ['Boishakh', 'Joishtho', 'Asharh', 'Srabon', 'Bhadro', 'Ashwin', 'Kartik', 'Agrahayan', 'Poush', 'Magh', 'Falgun', 'Chaitra'],
  ur: ['بیساکھ', 'جیٹھ', 'آساڑھ', 'ساون', 'بھادوں', 'آسوج', 'کاتک', 'اگہن', 'پوس', 'ماگھ', 'پھاگن', 'چیت'],
  ar: ['بايشاخ', 'جيشتو', 'آشاره', 'سرابون', 'بهادرو', 'أشوين', 'كارتيك', 'أغراهايان', 'بوش', 'ماغ', 'فالغون', 'تشايترا'],
};

const BN_ERA_LABEL: Record<VoiceLanguage, string> = {
  bn: 'বঙ্গাব্দ',
  en: 'Bangabda',
  ur: 'بنگالی سال',
  ar: 'بنجابدا',
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function localizeDigits(input: number | string, lang: VoiceLanguage): string {
  const s = String(input);
  if (lang === 'bn') return s.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
  if (lang === 'ar') return s.replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
  return s;
}

export function toBengaliDigits(input: number | string): string {
  return localizeDigits(input, 'bn');
}

function getLocaleForLang(lang: VoiceLanguage): string {
  switch (lang) {
    case 'bn': return 'bn-BD';
    case 'ar': return 'ar-SA';
    case 'ur': return 'ur-PK';
    default: return 'en-GB';
  }
}

export function formatGregorianDate(
  epochMs: number,
  timeZone: string,
  lang: VoiceLanguage = 'en'
): string {
  return new Intl.DateTimeFormat(getLocaleForLang(lang), {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(epochMs));
}

const HIJRI_RAMADAN_NAME: Record<VoiceLanguage, string> = {
  en: 'Ramadan',
  bn: 'রমজান',
  ur: 'رمضان',
  ar: 'رمضان',
};

const HIJRI_ERA_LABEL: Record<VoiceLanguage, string> = {
  en: 'AH',
  bn: 'হিজরি',
  ur: 'ہجری',
  ar: 'هـ',
};

/**
 * Parses a 24-hour time string ("HH:mm", "H:mm", or "HH:mm:ss") into padded 12-hour components.
 * Midnight ("00:xx" or "24:xx") -> 12:xx AM; Noon ("12:xx") -> 12:xx PM.
 */
export function formatTime12hParts(
  hhmm: string | null | undefined
): { time: string; period: 'AM' | 'PM'; formatted: string } | null {
  if (!hhmm) return null;
  const match = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(rawHour) || !Number.isFinite(minute) || minute < 0 || minute > 59 || rawHour < 0 || rawHour > 24) {
    return null;
  }
  const h24 = rawHour === 24 ? 0 : rawHour;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const time = `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { time, period, formatted: `${time} ${period}` };
}

/**
 * Formats 24-hour "HH:mm" into either 12-hour ("04:30 AM", "12:00 PM", "01:30 PM", "12:00 AM")
 * or 24-hour ("04:30", "13:30"). Defaults to 12-hour AM/PM format.
 */
export function formatTimeDisplay(
  hhmm: string | null | undefined,
  format: TimeFormat = '12h'
): string {
  if (!hhmm) return '--:--';
  const match = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return hhmm || '--:--';
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(rawHour) || !Number.isFinite(minute) || minute < 0 || minute > 59 || rawHour < 0 || rawHour > 24) {
    return hhmm || '--:--';
  }
  const h24 = rawHour === 24 ? 0 : rawHour;
  if (format === '24h') {
    return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

/**
 * Formats an exact UTC epoch timestamp as a live local clock strictly in the target IANA timezone.
 * Uses explicit part conversion so midnight ("00:xx" / "24:xx") always renders "12:xx AM"
 * and noon ("12:xx") always renders "12:xx PM" with two-digit padded hours.
 */
export function formatLiveClockInZone(
  epochMs: number,
  timeZone: string,
  format: TimeFormat = '12h',
  showSeconds = true
): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(epochMs));
    const rawH = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const h24 = rawH === 24 ? 0 : rawH;
    const mm = String(parts.find((p) => p.type === 'minute')?.value ?? '00').padStart(2, '0');
    const ss = String(parts.find((p) => p.type === 'second')?.value ?? '00').padStart(2, '0');
    if (format === '24h') {
      return showSeconds
        ? `${String(h24).padStart(2, '0')}:${mm}:${ss}`
        : `${String(h24).padStart(2, '0')}:${mm}`;
    }
    const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const time = showSeconds
      ? `${String(h12).padStart(2, '0')}:${mm}:${ss}`
      : `${String(h12).padStart(2, '0')}:${mm}`;
    return `${time} ${period}`;
  } catch {
    return '--:--';
  }
}

/**
 * Formats an ISO string or epoch timestamp into 12-hour time with AM/PM (e.g. "04:30 AM").
 */
export function formatTime12hFromDate(
  input: string | number | Date | null | undefined,
  timeZone?: string,
  showSeconds = false
): string {
  if (input === null || input === undefined) return '--:--';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '--:--';
  const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return formatLiveClockInZone(d.getTime(), tz, '12h', showSeconds);
}

/**
 * Formats an ISO string or epoch timestamp into a readable date + 12-hour AM/PM time.
 */
export function formatDateTime12h(
  input: string | number | Date | null | undefined,
  timeZone?: string
): string {
  if (input === null || input === undefined) return '--';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '--';
  const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  try {
    const datePart = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(d);
    const timePart = formatLiveClockInZone(d.getTime(), tz, '12h', false);
    return `${datePart}, ${timePart}`;
  } catch {
    return d.toISOString();
  }
}

/**
 * Computes current UTC offset string and detects whether DST is currently active in the IANA timezone.
 */
export function getTimezoneStatus(
  epochMs: number,
  timeZone: string
): { offsetLabel: string; zoneAbbr: string; isDstActive: boolean; deviceDiffers: boolean } {
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const getOffsetMinutes = (ts: number, tz: string): number => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(ts));
    const v = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const h = v('hour') === 24 ? 0 : v('hour');
    const asUtc = Date.UTC(v('year'), v('month') - 1, v('day'), h, v('minute'), 0);
    return Math.round((asUtc - ts) / 60000);
  };

  try {
    const curOff = getOffsetMinutes(epochMs, timeZone);
    const janOff = getOffsetMinutes(Date.UTC(new Date(epochMs).getUTCFullYear(), 0, 15, 12), timeZone);
    const julOff = getOffsetMinutes(Date.UTC(new Date(epochMs).getUTCFullYear(), 6, 15, 12), timeZone);
    const standardOff = Math.min(janOff, julOff);
    const isDstActive = janOff !== julOff && curOff > standardOff;
    const sign = curOff >= 0 ? '+' : '-';
    const abs = Math.abs(curOff);
    const hh = String(Math.floor(abs / 60)).padStart(2, '0');
    const mm = String(abs % 60).padStart(2, '0');
    const zoneAbbr =
      new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' })
        .formatToParts(new Date(epochMs))
        .find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
    return {
      offsetLabel: `UTC${sign}${hh}:${mm}`,
      zoneAbbr,
      isDstActive,
      deviceDiffers: deviceTz !== timeZone,
    };
  } catch {
    return { offsetLabel: 'UTC+00:00', zoneAbbr: timeZone, isDstActive: false, deviceDiffers: false };
  }
}

/**
 * Formats Hijri (Islamic) date prioritizing confirmed local moon-sighting start date when available.
 * Applies a single clamped adjustment (-2..+2 days) without double-adding or mutating base dates.
 */
export function formatHijriDate(
  epochMs: number,
  timeZone: string,
  offsetDays = 0,
  lang: VoiceLanguage = 'en',
  overrideText?: string,
  options?: {
    method?: HijriCalendarMethod;
    officialRamadanStartDate?: string | null;
    moonSightingConfirmed?: boolean;
    localDateIso?: string;
    applyOfficialStart?: boolean;
  }
): string {
  if (overrideText && overrideText.trim()) return overrideText.trim();
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(offsetDays || 0)));

  // Prioritize official confirmed local moon-sighting Ramadan start date when active
  if (
    options?.applyOfficialStart &&
    options?.moonSightingConfirmed &&
    options?.officialRamadanStartDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(options.officialRamadanStartDate) &&
    options?.localDateIso
  ) {
    const [sy, sm, sd] = options.officialRamadanStartDate.split('-').map(Number);
    const [cy, cm, cd] = options.localDateIso.split('-').map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const curUtc = Date.UTC(cy, cm - 1, cd);
    const ramadanDay = Math.floor((curUtc - startUtc) / (24 * 3600 * 1000)) + 1 + clampedOffset;
    if (ramadanDay >= 1 && ramadanDay <= 30) {
      return `${localizeDigits(ramadanDay, lang)} ${HIJRI_RAMADAN_NAME[lang]} ${localizeDigits(1448, lang)} ${HIJRI_ERA_LABEL[lang]}`;
    }
  }

  const adjustedMs = epochMs + clampedOffset * 24 * 60 * 60 * 1000;
  const calKey =
    options?.method === 'islamic_civil' ? 'islamic-civil' : 'islamic-umalqura';
  const locale = `${getLocaleForLang(lang)}-u-ca-${calKey}`;
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(adjustedMs));
  } catch {
    try {
      return new Intl.DateTimeFormat(`${getLocaleForLang(lang)}-u-ca-islamic`, {
        timeZone,
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(adjustedMs));
    } catch {
      return 'Ramadan 1448 AH';
    }
  }
}

/**
 * Calculates the revised Bengali calendar (Bangabda) date with Admin +/- day correction
 * and multi-language display (bn, en, ur, ar).
 */
export function formatBengaliDate(
  epochMs: number,
  timeZone: string,
  offsetDays = 0,
  lang: VoiceLanguage = 'bn',
  overrideText?: string
): string {
  if (overrideText && overrideText.trim()) return overrideText.trim();
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(offsetDays || 0)));
  const adjustedMs = epochMs + clampedOffset * 24 * 60 * 60 * 1000;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(adjustedMs));
  const gy = Number(parts.find((p) => p.type === 'year')?.value ?? 2026);
  const gm = Number(parts.find((p) => p.type === 'month')?.value ?? 1);
  const gd = Number(parts.find((p) => p.type === 'day')?.value ?? 1);

  const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const bnMonthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(gy) ? 30 : 29, 30];

  const curUtc = Date.UTC(gy, gm - 1, gd);
  const pohelaThisYear = Date.UTC(gy, 3, 14);
  const afterPohela = curUtc >= pohelaThisYear;
  const bnYear = afterPohela ? gy - 593 : gy - 594;
  const startUtc = afterPohela ? pohelaThisYear : Date.UTC(gy - 1, 3, 14);

  let diffDays = Math.floor((curUtc - startUtc) / (24 * 3600 * 1000));
  let mIdx = 0;
  while (mIdx < 11 && diffDays >= bnMonthLengths[mIdx]) {
    diffDays -= bnMonthLengths[mIdx];
    mIdx++;
  }
  const bnDay = diffDays + 1;
  return `${localizeDigits(bnDay, lang)} ${BN_MONTHS[lang][mIdx]}, ${localizeDigits(bnYear, lang)} ${BN_ERA_LABEL[lang]}`;
}

export function getPrayerDisplayName(
  key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha',
  lang: VoiceLanguage
): string {
  const map: Record<typeof key, Record<VoiceLanguage, string>> = {
    fajr: { en: 'Fajr', bn: 'ফজর', ur: 'فجر', ar: 'الفجر' },
    dhuhr: { en: 'Dhuhr', bn: 'যোহর', ur: 'ظہر', ar: 'الظهر' },
    asr: { en: 'Asr', bn: 'আসর', ur: 'عصر', ar: 'العصر' },
    maghrib: { en: 'Maghrib', bn: 'মাগরিব', ur: 'مغرب', ar: 'المغرب' },
    isha: { en: 'Isha', bn: 'এশা', ur: 'عشاء', ar: 'العشاء' },
  };
  return map[key][lang];
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToHHmm(total: number): string {
  const wrapped = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

export function getMinutesInZone(epochMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(epochMs));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return (h === 24 ? 0 : h) * 60 + m;
}

export function deriveDailyPrayers(sehriEndHHmm: string, iftarHHmm: string): PrayerWindow[] {
  const fajr = hhmmToMinutes(sehriEndHHmm) + 2;
  const maghrib = hhmmToMinutes(iftarHHmm);
  const dhuhr = 12 * 60 + 15;
  const asr = Math.max(dhuhr + 150, maghrib - 105);
  const isha = maghrib + 78;

  return [
    { key: 'fajr', label: 'Fajr', bengaliLabel: 'ফজর', timeHHmm: minutesToHHmm(fajr), startMinutes: fajr },
    { key: 'dhuhr', label: 'Dhuhr', bengaliLabel: 'যোহর', timeHHmm: minutesToHHmm(dhuhr), startMinutes: dhuhr },
    { key: 'asr', label: 'Asr', bengaliLabel: 'আসর', timeHHmm: minutesToHHmm(asr), startMinutes: asr },
    { key: 'maghrib', label: 'Maghrib', bengaliLabel: 'মাগরিব', timeHHmm: minutesToHHmm(maghrib), startMinutes: maghrib },
    { key: 'isha', label: 'Isha', bengaliLabel: 'এশা', timeHHmm: minutesToHHmm(isha), startMinutes: isha },
  ];
}
