import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  Pin,
  Play,
  Share2,
  ShieldAlert,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioQueueSnapshot } from '../lib/audioQueue';
import type { NotificationPermState } from '../hooks/usePushNotifications';
import {
  formatBengaliDate,
  formatGregorianDate,
  formatHijriDate,
  formatLiveClockInZone,
  formatTimeDisplay,
  getPrayerDisplayName,
  getTimezoneStatus,
} from '../lib/calendar';
import {
  addDaysToIso,
  calculateDailyPrayerSchedule,
  computeLivePrayerStatus,
  hhmmToMinutes,
  localToEpochMs,
} from '../lib/prayerCalc';
import {
  LANGUAGE_META,
  type DailyPrayerSchedule,
  type PersonalPreferences,
  type PrayerKey,
  type PublicAppState,
  type PushCategory,
  type ScheduledAlertInstance,
  type TimeFormat,
  type VoiceLanguage,
} from '../types';
import { PersonalPreferencesPanel } from './PersonalPreferencesPanel';
import { PublicGuidanceSections } from './PublicGuidanceSections';
import { PWAInstallButton } from './PWAInstallButton';
import { TimetableShareModal } from './TimetableShareModal';

const HERO_IMG = '/src/assets/images/hero_ramadan_courtyard_1798214748741.jpg';
const SEHRI_IMG = '/src/assets/images/sehri_pre_dawn_1798214748638.jpg';
const IFTAR_IMG = '/src/assets/images/iftar_golden_hour_1798214749452.jpg';
const DOME_IMG = '/src/assets/images/sanctuary_acoustic_dome_1798214749706.jpg';

const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

interface PublicPortalProps {
  state: PublicAppState;
  audioSnapshot: AudioQueueSnapshot;
  personalPrefs: PersonalPreferences | null;
  personalSavedAt: string | null;
  onUpdatePersonalPrefs: (updater: (prev: PersonalPreferences) => PersonalPreferences) => void;
  onSavePersonalPrefs: (next: PersonalPreferences) => void;
  onTogglePersonalInterval: (type: 'sehri' | 'iftar', minutes: number) => void;
  onTogglePersonalCategory: (category: PushCategory) => void;
  onResetPersonalPrefs: () => void;
  onPersonalVolumeChange: (val: number) => void;
  pushState: {
    supportsPush: boolean;
    permission: NotificationPermState;
    subscribed: boolean;
    busy: boolean;
    statusMessage: string | null;
    subscribe: () => Promise<boolean>;
    unsubscribe: () => Promise<void>;
    sendTestPush: (lang: VoiceLanguage) => Promise<boolean>;
  };
  onEnableVoiceAlerts: () => void;
  onDisableVoiceAlerts: () => void;
  onPreviewAlert: (alert: ScheduledAlertInstance, langOverride?: VoiceLanguage) => void;
  onTestIftarSequence: (lang: VoiceLanguage) => void;
  onOpenAdmin: () => void;
}

function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--:--';
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCountdown(targetMs: number | null | undefined, nowMs: number): string {
  if (!targetMs) return '--:--:--';
  return formatDurationMs(targetMs - nowMs);
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function getDateIsoInZone(epochMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(epochMs));
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

const UI_LABELS: Record<
  VoiceLanguage,
  {
    tripleDateHeading: string;
    gregorian: string;
    hijri: string;
    bengali: string;
    prayerCol: string;
    startCol: string;
    endCol: string;
    iqamahCol: string;
    nextDayNote: string;
    currentStatus: string;
    elapsedLabel: string;
    remainingLabel: string;
    nextPrayerLabel: string;
    approvedLabel: string;
    estimatedLabel: string;
    sunriseLabel: string;
    taraweehLabel: string;
    intervalNote: string;
  }
> = {
  en: {
    tripleDateHeading: 'Today’s Triple Calendar Date',
    gregorian: 'Gregorian',
    hijri: 'Hijri (Islamic)',
    bengali: 'Bengali (Bangabda)',
    prayerCol: 'Prayer',
    startCol: 'Start',
    endCol: 'End',
    iqamahCol: 'Iqamah (Jamaat)',
    nextDayNote: '+1 day',
    currentStatus: 'Current Period',
    elapsedLabel: 'Elapsed',
    remainingLabel: 'Remaining',
    nextPrayerLabel: 'Next Prayer',
    approvedLabel: 'Approved',
    estimatedLabel: 'Estimated',
    sunriseLabel: 'Sunrise',
    taraweehLabel: 'Taraweeh',
    intervalNote: 'Between Fard periods',
  },
  bn: {
    tripleDateHeading: 'আজকের ত্রি-ক্যালেন্ডার তারিখ',
    gregorian: 'ইংরেজি (গ্রেগরিয়ান)',
    hijri: 'হিজরি (আরবি)',
    bengali: 'বাংলা (বঙ্গাব্দ)',
    prayerCol: 'নামাজ',
    startCol: 'শুরু',
    endCol: 'শেষ',
    iqamahCol: 'ইকামত (জামাত)',
    nextDayNote: 'পরদিন',
    currentStatus: 'বর্তমান ওয়াক্ত',
    elapsedLabel: 'অতিবাহিত',
    remainingLabel: 'বাকি',
    nextPrayerLabel: 'পরবর্তী নামাজ',
    approvedLabel: 'অনুমোদিত',
    estimatedLabel: 'আনুমানিক',
    sunriseLabel: 'সূর্যোদয়',
    taraweehLabel: 'তারাবিহ',
    intervalNote: 'ফরজ ওয়াক্তের মধ্যবর্তী সময়',
  },
  ur: {
    tripleDateHeading: 'آج کی تین کیلنڈر تاریخ',
    gregorian: 'عیسوی',
    hijri: 'ہجری (اسلامی)',
    bengali: 'بنگالی (بنگابدا)',
    prayerCol: 'نماز',
    startCol: 'آغاز',
    endCol: 'اختتام',
    iqamahCol: 'اقامت (جماعت)',
    nextDayNote: 'اگلا دن',
    currentStatus: 'موجودہ وقت',
    elapsedLabel: 'گزر گیا',
    remainingLabel: 'باقی',
    nextPrayerLabel: 'اگلی نماز',
    approvedLabel: 'منظور شدہ',
    estimatedLabel: 'تخمینی',
    sunriseLabel: 'طلوع آفتاب',
    taraweehLabel: 'تراویح',
    intervalNote: 'فرض اوقات کا درمیانی وقفہ',
  },
  ar: {
    tripleDateHeading: 'تاريخ اليوم بالتقاويم الثلاثة',
    gregorian: 'الميلادي',
    hijri: 'الهجري',
    bengali: 'البنغالي',
    prayerCol: 'الصلاة',
    startCol: 'البداية',
    endCol: 'النهاية',
    iqamahCol: 'الإقامة',
    nextDayNote: 'اليوم التالي',
    currentStatus: 'الفترة الحالية',
    elapsedLabel: 'المنقضي',
    remainingLabel: 'المتبقي',
    nextPrayerLabel: 'الصلاة القادمة',
    approvedLabel: 'معتمد',
    estimatedLabel: 'تقديري',
    sunriseLabel: 'الشروق',
    taraweehLabel: 'التراويح',
    intervalNote: 'بين الصلوات المفروضة',
  },
};

export const PublicPortal: React.FC<PublicPortalProps> = ({
  state,
  audioSnapshot,
  personalPrefs,
  personalSavedAt,
  onUpdatePersonalPrefs,
  onSavePersonalPrefs,
  onTogglePersonalInterval,
  onTogglePersonalCategory,
  onResetPersonalPrefs,
  onPersonalVolumeChange,
  pushState,
  onEnableVoiceAlerts,
  onDisableVoiceAlerts,
  onPreviewAlert,
  onTestIftarSequence,
  onOpenAdmin,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const [displayLang, setDisplayLang] = useState<VoiceLanguage>(
    personalPrefs?.language ?? state.settings.defaultLanguage
  );
  const [timetableFilter, setTimetableFilter] = useState<'all' | 'upcoming' | 'overrides'>('all');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (personalPrefs?.language) {
      setDisplayLang(personalPrefs.language);
    }
  }, [personalPrefs?.language]);

  const labels = UI_LABELS[displayLang];
  const ps = state.prayerSettings;
  const countdownFlags = ps.countdowns;

  // Global time format (12-Hour vs 24-Hour) applied consistently everywhere including poster/print/share
  const timeFormat: TimeFormat = personalPrefs?.timeFormat ?? ps.defaultTimeFormat ?? '12h';

  // Use visitor's personal location/GPS if enabled, otherwise madrasa's official location
  const isVisitorLocation = Boolean(personalPrefs?.usePersonalLocation && personalPrefs.selectedLocation);
  const activeTimezone = isVisitorLocation
    ? personalPrefs!.selectedLocation.timezone
    : ps.timezone || state.settings.timezone;
  const activeLatitude = isVisitorLocation ? personalPrefs!.selectedLocation.latitude : ps.latitude;
  const activeLongitude = isVisitorLocation ? personalPrefs!.selectedLocation.longitude : ps.longitude;
  const activeLocationLabel = isVisitorLocation
    ? `${personalPrefs!.selectedLocation.city}, ${personalPrefs!.selectedLocation.state}`
    : state.settings.locationName;

  const tzStatus = useMemo(
    () => getTimezoneStatus(nowMs, activeTimezone),
    [Math.floor(nowMs / 30000), activeTimezone]
  );
  const liveLocalClock = useMemo(
    () => formatLiveClockInZone(nowMs, activeTimezone, timeFormat, true),
    [nowMs, activeTimezone, timeFormat]
  );

  // Non-overlapping Bengali & Hijri adjustments (Personal REPLACES official — never double-added!)
  const effectiveBanglaOffset = personalPrefs?.usePersonalBanglaOffset
    ? personalPrefs.banglaDateAdjustment
    : ps.bengaliOffsetDays;
  const effectiveHijriOffset = personalPrefs?.usePersonalHijriOffset
    ? personalPrefs.hijriDateAdjustment
    : ps.hijriOffsetDays;
  const effectiveHijriMethod = personalPrefs?.usePersonalHijriOffset
    ? personalPrefs.hijriMethod
    : ps.hijriMethod;

  // Recompute local date string automatically whenever midnight passes in the active timezone
  const localTodayDate = useMemo(
    () => getDateIsoInZone(nowMs, activeTimezone),
    [Math.floor(nowMs / 15000), activeTimezone]
  );
  const localYesterdayDate = useMemo(() => addDaysToIso(localTodayDate, -1), [localTodayDate]);
  const localTomorrowDate = useMemo(() => addDaysToIso(localTodayDate, 1), [localTodayDate]);

  // Effective today/yesterday/tomorrow schedules (madrasa approved/server vs visitor coordinates astronomical calc)
  const { todaySched, yesterdaySched, tomorrowSched } = useMemo((): {
    todaySched: DailyPrayerSchedule;
    yesterdaySched: DailyPrayerSchedule;
    tomorrowSched: DailyPrayerSchedule;
  } => {
    if (isVisitorLocation) {
      const makeFor = (d: string): DailyPrayerSchedule => {
        const calc = calculateDailyPrayerSchedule(d, {
          latitude: activeLatitude,
          longitude: activeLongitude,
          timezone: activeTimezone,
          asrMadhhab: ps.asrMadhhab,
          method: ps.method,
          taraweehDefault: ps.defaultTaraweehTime,
        });
        return {
          date: d,
          sehriEnd: calc.sehriEnd,
          iftarTime: calc.iftarTime,
          sunrise: calc.sunrise,
          taraweehTime: calc.taraweehTime,
          prayers: calc.prayers,
          source: 'estimated',
        };
      };
      return {
        todaySched: makeFor(localTodayDate),
        yesterdaySched: makeFor(localYesterdayDate),
        tomorrowSched: makeFor(localTomorrowDate),
      };
    }

    // Use madrasa server schedule for exact match on today/yesterday/tomorrow
    const resolveMadrasa = (d: string, fallback: DailyPrayerSchedule): DailyPrayerSchedule => {
      if (state.dailyPrayerSchedules[d]) {
        return { ...state.dailyPrayerSchedules[d], source: 'approved' };
      }
      if (d === fallback.date) return fallback;
      const calc = calculateDailyPrayerSchedule(d, {
        latitude: ps.latitude,
        longitude: ps.longitude,
        timezone: ps.timezone || state.settings.timezone,
        asrMadhhab: ps.asrMadhhab,
        method: ps.method,
        taraweehDefault: ps.defaultTaraweehTime,
      });
      return {
        date: d,
        sehriEnd: calc.sehriEnd,
        iftarTime: calc.iftarTime,
        sunrise: calc.sunrise,
        taraweehTime: calc.taraweehTime,
        prayers: calc.prayers,
        source: 'estimated',
      };
    };

    return {
      todaySched: resolveMadrasa(localTodayDate, state.todayPrayerSchedule),
      yesterdaySched: resolveMadrasa(localYesterdayDate, state.yesterdayPrayerSchedule),
      tomorrowSched: resolveMadrasa(localTomorrowDate, state.tomorrowPrayerSchedule),
    };
  }, [
    isVisitorLocation,
    activeLatitude,
    activeLongitude,
    activeTimezone,
    localTodayDate,
    localYesterdayDate,
    localTomorrowDate,
    ps,
    state.settings.timezone,
    state.dailyPrayerSchedules,
    state.todayPrayerSchedule,
    state.yesterdayPrayerSchedule,
    state.tomorrowPrayerSchedule,
  ]);

  // Triple Calendar Date Display (prioritizes official local moon sighting & single non-overlapping adjustment)
  const gregorianDate = useMemo(
    () => formatGregorianDate(nowMs, activeTimezone, displayLang),
    [Math.floor(nowMs / 60000), activeTimezone, displayLang]
  );
  const hijriDate = useMemo(
    () =>
      formatHijriDate(
        nowMs,
        activeTimezone,
        effectiveHijriOffset,
        displayLang,
        isVisitorLocation ? undefined : todaySched.hijriOverride,
        {
          method: effectiveHijriMethod,
          officialRamadanStartDate: ps.officialRamadanStartDate,
          moonSightingConfirmed: ps.moonSightingConfirmed,
          localDateIso: localTodayDate,
          applyOfficialStart: !isVisitorLocation && !personalPrefs?.usePersonalHijriOffset,
        }
      ),
    [
      Math.floor(nowMs / 60000),
      activeTimezone,
      effectiveHijriOffset,
      effectiveHijriMethod,
      displayLang,
      isVisitorLocation,
      todaySched.hijriOverride,
      ps.officialRamadanStartDate,
      ps.moonSightingConfirmed,
      localTodayDate,
      personalPrefs?.usePersonalHijriOffset,
    ]
  );
  const bengaliDate = useMemo(
    () =>
      formatBengaliDate(
        nowMs,
        activeTimezone,
        effectiveBanglaOffset,
        displayLang,
        isVisitorLocation ? undefined : todaySched.bengaliOverride
      ),
    [Math.floor(nowMs / 60000), activeTimezone, effectiveBanglaOffset, displayLang, isVisitorLocation, todaySched.bengaliOverride]
  );

  // Live 1-second Prayer Countdown Engine (automatically crosses midnight & moves to next prayer)
  const livePrayer = useMemo(
    () =>
      computeLivePrayerStatus(
        nowMs,
        localTodayDate,
        todaySched.prayers,
        tomorrowSched.prayers.fajr.start,
        yesterdaySched.prayers.isha,
        activeTimezone
      ),
    [nowMs, localTodayDate, todaySched.prayers, tomorrowSched.prayers.fajr.start, yesterdaySched.prayers.isha, activeTimezone]
  );

  // Effective Next Sehri, Next Iftar, Next Taraweeh countdown targets
  const effectiveNextSehri = useMemo(() => {
    if (!isVisitorLocation && state.nextSehri && state.nextSehri.timestamp > nowMs) {
      return state.nextSehri;
    }
    const todayTs = localToEpochMs(localTodayDate, todaySched.sehriEnd, activeTimezone);
    if (todayTs > nowMs) {
      return {
        date: localTodayDate,
        ramadanDay: state.timetable.find((r) => r.date === localTodayDate)?.day ?? 0,
        timeHHmm: todaySched.sehriEnd,
        timestamp: todayTs,
        source: todaySched.source,
      };
    }
    const tomorrowTs = localToEpochMs(localTomorrowDate, tomorrowSched.sehriEnd, activeTimezone);
    return {
      date: localTomorrowDate,
      ramadanDay: state.timetable.find((r) => r.date === localTomorrowDate)?.day ?? 0,
      timeHHmm: tomorrowSched.sehriEnd,
      timestamp: tomorrowTs,
      source: tomorrowSched.source,
    };
  }, [isVisitorLocation, state.nextSehri, state.timetable, nowMs, localTodayDate, localTomorrowDate, todaySched, tomorrowSched, activeTimezone]);

  const effectiveNextIftar = useMemo(() => {
    if (!isVisitorLocation && state.nextIftar && state.nextIftar.timestamp > nowMs) {
      return state.nextIftar;
    }
    const todayTs = localToEpochMs(localTodayDate, todaySched.iftarTime, activeTimezone);
    if (todayTs > nowMs) {
      return {
        date: localTodayDate,
        ramadanDay: state.timetable.find((r) => r.date === localTodayDate)?.day ?? 0,
        timeHHmm: todaySched.iftarTime,
        timestamp: todayTs,
        source: todaySched.source,
      };
    }
    const tomorrowTs = localToEpochMs(localTomorrowDate, tomorrowSched.iftarTime, activeTimezone);
    return {
      date: localTomorrowDate,
      ramadanDay: state.timetable.find((r) => r.date === localTomorrowDate)?.day ?? 0,
      timeHHmm: tomorrowSched.iftarTime,
      timestamp: tomorrowTs,
      source: tomorrowSched.source,
    };
  }, [isVisitorLocation, state.nextIftar, state.timetable, nowMs, localTodayDate, localTomorrowDate, todaySched, tomorrowSched, activeTimezone]);

  const effectiveNextTaraweeh = useMemo(() => {
    if (!isVisitorLocation && state.nextTaraweeh && state.nextTaraweeh.timestamp > nowMs) {
      return state.nextTaraweeh;
    }
    const tToday = todaySched.taraweehTime || ps.defaultTaraweehTime;
    if (tToday) {
      const ts = localToEpochMs(localTodayDate, tToday, activeTimezone);
      if (ts > nowMs) {
        return { date: localTodayDate, timeHHmm: tToday, timestamp: ts, source: todaySched.source };
      }
    }
    const tTom = tomorrowSched.taraweehTime || ps.defaultTaraweehTime;
    if (tTom) {
      const ts = localToEpochMs(localTomorrowDate, tTom, activeTimezone);
      return { date: localTomorrowDate, timeHHmm: tTom, timestamp: ts, source: tomorrowSched.source };
    }
    return null;
  }, [isVisitorLocation, state.nextTaraweeh, nowMs, localTodayDate, localTomorrowDate, todaySched, tomorrowSched, ps.defaultTaraweehTime, activeTimezone]);

  const sehriCountdown = formatCountdown(effectiveNextSehri?.timestamp, nowMs);
  const iftarCountdown = formatCountdown(effectiveNextIftar?.timestamp, nowMs);
  const taraweehCountdown = formatCountdown(effectiveNextTaraweeh?.timestamp, nowMs);

  const filteredTimetable = useMemo(() => {
    if (timetableFilter === 'upcoming') {
      return state.timetable.filter((row) => row.date >= localTodayDate);
    }
    if (timetableFilter === 'overrides') {
      return state.timetable.filter(
        (row) => Boolean(state.settings.dateOverrides[row.date] || state.dailyPrayerSchedules[row.date])
      );
    }
    return state.timetable;
  }, [state.timetable, localTodayDate, state.settings.dateOverrides, state.dailyPrayerSchedules, timetableFilter]);

  const nextScheduledAlert = useMemo(() => {
    return state.todaySchedule.find((a) => a.fireTimestamp > nowMs && !a.fired) || null;
  }, [state.todaySchedule, nowMs]);

  const sampleSehriRule =
    state.settings.rules.find((r) => r.eventType === 'sehri' && r.minutesBefore === 10) ||
    state.settings.rules.find((r) => r.eventType === 'sehri');
  const sampleIftarRule =
    state.settings.rules.find((r) => r.eventType === 'iftar' && r.minutesBefore === 5) ||
    state.settings.rules.find((r) => r.eventType === 'iftar');

  const voiceActive = audioSnapshot.enabled && audioSnapshot.unlocked;

  const permLabel =
    pushState.permission === 'granted'
      ? pushState.subscribed
        ? 'Granted · Subscribed'
        : 'Granted · Not Subscribed'
      : pushState.permission === 'denied'
        ? 'Blocked in Browser'
        : pushState.permission === 'unsupported'
          ? 'Unsupported Browser'
          : 'Not Enabled Yet';

  const currentPrayerLabel = livePrayer.currentKey
    ? getPrayerDisplayName(livePrayer.currentKey, displayLang)
    : livePrayer.currentLabel;
  const nextPrayerLabel = getPrayerDisplayName(livePrayer.nextKey, displayLang);
  const activeSourceLabel = todaySched.source === 'approved' ? labels.approvedLabel : labels.estimatedLabel;

  return (
    <div className="space-y-16 pb-24">
      {state.portalInfo.madrasa.bannerVisible && state.portalInfo.madrasa.bannerMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#9A6B25]/30 bg-[#9A6B25]/10 px-5 py-3 text-center text-sm font-medium text-[#191C1B]"
        >
          {state.portalInfo.madrasa.bannerMessage}
        </div>
      )}

      {/* Hero Band */}
      <section id="countdowns" className="relative overflow-hidden rounded-2xl bg-[#0F241B] text-[#F8F6F1]">
        <img
          src={HERO_IMG}
          alt="Quiet limestone mosque courtyard archway illuminated by a brass lantern at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A1B14]/94 via-[#0A1B14]/78 to-[#0A1B14]/42" />

        <div className="relative z-10 px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E8C97E]">
              <span>{activeLocationLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {activeTimezone} ({tzStatus.zoneAbbr})
              </span>
              {tzStatus.isDstActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>DST Active</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {ps.asrMadhhab === 'hanafi' ? 'Hanafi Asr' : 'Standard Asr'}
              </span>
              {isVisitorLocation && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Personal location</span>
                </>
              )}
            </div>

            <h1 className="font-display mt-3 text-3xl font-medium leading-[1.12] tracking-tight text-white sm:text-5xl">
              {state.pwaConfig.appName}
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#F8F6F1]/82 sm:text-base">
              {state.pwaConfig.description}
            </p>

            {/* Live Selected Location Local Clock */}
            <div className="mt-4 inline-flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/15 pt-3 text-xs text-[#F8F6F1]/90">
              <span>Local Time ({activeTimezone}):</span>
              <span className="font-mono text-base font-semibold text-[#E8C97E] tabular-nums">
                {liveLocalClock}
              </span>
              <span>· {timeFormat === '12h' ? '12-Hour (AM/PM)' : '24-Hour'}</span>
              {tzStatus.deviceDiffers && (
                <span className="text-[#F8F6F1]/75">· Differs from device clock</span>
              )}
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {voiceActive ? (
                <button
                  type="button"
                  onClick={onDisableVoiceAlerts}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#0F5132] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  Disable Voice Alerts
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onEnableVoiceAlerts}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#156941] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  Enable Voice Alerts
                </button>
              )}

              <PWAInstallButton
                variant="hero"
                appName={state.pwaConfig.appName}
                enabled={state.pwaConfig.installPromptEnabled}
              />

              <button
                type="button"
                onClick={() => onTestIftarSequence(displayLang)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Test Iftar &amp; Adhan
              </button>

              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Poster / Print
              </button>
            </div>

            {nextScheduledAlert && (
              <p className="mt-4 text-xs text-[#F8F6F1]/75 tabular-nums">
                Next scheduled voice cue: {formatTimeDisplay(nextScheduledAlert.fireTimeHHmm, timeFormat)} ({nextScheduledAlert.label})
                {' · '}
                {LANGUAGE_META[nextScheduledAlert.language].name}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* TRIPLE DATE DISPLAY: Bengali · Gregorian · Hijri with 4-Language Switcher */}
      {countdownFlags.showTripleDate && (
        <section
          aria-label="Triple calendar date display"
          className="-mt-10 rounded-xl border border-[#191C1B]/12 bg-white p-5 sm:p-6 shadow-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#191C1B]/8 pb-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#0F5132] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#191C1B]">{labels.tripleDateHeading}</h2>
              {(effectiveHijriOffset !== 0 || effectiveBanglaOffset !== 0 || ps.moonSightingConfirmed) && (
                <span className="text-xs text-[#9A6B25] tabular-nums">
                  · {ps.moonSightingConfirmed && !personalPrefs?.usePersonalHijriOffset ? 'Moon Sighting Confirmed' : ''}
                  {ps.moonSightingConfirmed && !personalPrefs?.usePersonalHijriOffset && (effectiveHijriOffset !== 0 || effectiveBanglaOffset !== 0) ? ' · ' : ''}
                  {effectiveHijriOffset !== 0 ? `Hijri ${effectiveHijriOffset > 0 ? '+' : ''}${effectiveHijriOffset}d` : ''}
                  {effectiveHijriOffset !== 0 && effectiveBanglaOffset !== 0 ? ', ' : ''}
                  {effectiveBanglaOffset !== 0 ? `Bangla ${effectiveBanglaOffset > 0 ? '+' : ''}${effectiveBanglaOffset}d` : ''}
                </span>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Display interface language"
              className="inline-flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1 self-start sm:self-auto"
            >
              {(['bn', 'en', 'ur', 'ar'] as VoiceLanguage[]).map((code) => (
                <button
                  key={code}
                  role="tab"
                  type="button"
                  aria-selected={displayLang === code}
                  onClick={() => setDisplayLang(code)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    displayLang === code
                      ? 'bg-white text-[#191C1B] shadow-sm'
                      : 'text-[#565D5A] hover:text-[#191C1B]'
                  }`}
                >
                  {LANGUAGE_META[code].nativeName}
                </button>
              ))}
            </div>
          </div>

          <div
            dir={LANGUAGE_META[displayLang].dir}
            className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 md:divide-x md:divide-[#191C1B]/10"
          >
            <div className="md:pr-4">
              <p className="text-xs font-medium text-[#565D5A]">{labels.bengali}</p>
              <p className="font-display mt-1 text-lg sm:text-xl font-medium text-[#191C1B]">
                {bengaliDate}
              </p>
              {!isVisitorLocation && todaySched.bengaliOverride && (
                <p className="mt-0.5 text-xs text-[#9A6B25]">Admin override</p>
              )}
            </div>

            <div className="md:px-5">
              <p className="text-xs font-medium text-[#565D5A]">{labels.gregorian}</p>
              <p className="font-display mt-1 text-lg sm:text-xl font-medium text-[#191C1B]">
                {gregorianDate}
              </p>
            </div>

            <div className="md:pl-5">
              <p className="text-xs font-medium text-[#565D5A]">{labels.hijri}</p>
              <p className="font-display mt-1 text-lg sm:text-xl font-medium text-[#0F5132]">
                {hijriDate}
              </p>
              {!isVisitorLocation && todaySched.hijriOverride && (
                <p className="mt-0.5 text-xs text-[#9A6B25]">Moon-sighting override</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* RAMADAN & STATUS LIVE COUNTDOWN STRIP */}
      <section aria-label="Live Ramadan countdowns" className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#191C1B]/12 bg-[#191C1B]/10 sm:grid-cols-2 lg:grid-cols-4">
        {countdownFlags.showSehriCountdown && (
          <div className="bg-white p-6">
            <div className="flex items-center justify-between gap-2 text-xs text-[#565D5A]">
              <span className="font-medium">Sehri Ends In</span>
              <span className={effectiveNextSehri?.source === 'approved' ? 'text-[#0F5132]' : 'text-[#9A6B25]'}>
                {effectiveNextSehri?.source === 'approved' ? labels.approvedLabel : labels.estimatedLabel}
              </span>
            </div>
            <p className="font-mono mt-2 text-3xl font-semibold tracking-tight text-[#191C1B] tabular-nums">
              {sehriCountdown}
            </p>
            <p className="mt-2 text-xs text-[#565D5A] tabular-nums">
              {effectiveNextSehri ? (
                <>
                  {effectiveNextSehri.ramadanDay > 0 ? `Day ${effectiveNextSehri.ramadanDay} · ` : ''}
                  <strong className="font-mono font-semibold text-[#191C1B]">
                    {formatTimeDisplay(effectiveNextSehri.timeHHmm, timeFormat)}
                  </strong>{' '}
                  ({formatShortDate(effectiveNextSehri.date)})
                </>
              ) : (
                'Schedule unavailable'
              )}
            </p>
          </div>
        )}

        {countdownFlags.showIftarCountdown && (
          <div className="bg-white p-6">
            <div className="flex items-center justify-between gap-2 text-xs text-[#565D5A]">
              <span className="font-medium">Iftar Begins In</span>
              <span className={effectiveNextIftar?.source === 'approved' ? 'text-[#0F5132]' : 'text-[#9A6B25]'}>
                {effectiveNextIftar?.source === 'approved' ? labels.approvedLabel : labels.estimatedLabel}
              </span>
            </div>
            <p className="font-mono mt-2 text-3xl font-semibold tracking-tight text-[#0F5132] tabular-nums">
              {iftarCountdown}
            </p>
            <p className="mt-2 text-xs text-[#565D5A] tabular-nums">
              {effectiveNextIftar ? (
                <>
                  {effectiveNextIftar.ramadanDay > 0 ? `Day ${effectiveNextIftar.ramadanDay} · ` : ''}
                  <strong className="font-mono font-semibold text-[#0F5132]">
                    {formatTimeDisplay(effectiveNextIftar.timeHHmm, timeFormat)}
                  </strong>{' '}
                  ({formatShortDate(effectiveNextIftar.date)})
                </>
              ) : (
                'Schedule unavailable'
              )}
            </p>
          </div>
        )}

        {countdownFlags.showTaraweehCountdown && effectiveNextTaraweeh ? (
          <div className="bg-white p-6">
            <div className="flex items-center justify-between gap-2 text-xs text-[#565D5A]">
              <span className="font-medium">{labels.taraweehLabel} In</span>
              <span className={effectiveNextTaraweeh.source === 'approved' ? 'text-[#0F5132]' : 'text-[#9A6B25]'}>
                {effectiveNextTaraweeh.source === 'approved' ? labels.approvedLabel : labels.estimatedLabel}
              </span>
            </div>
            <p className="font-mono mt-2 text-3xl font-semibold tracking-tight text-[#9A6B25] tabular-nums">
              {taraweehCountdown}
            </p>
            <p className="mt-2 text-xs text-[#565D5A] tabular-nums">
              <strong className="font-mono font-semibold text-[#9A6B25]">
                {formatTimeDisplay(effectiveNextTaraweeh.timeHHmm, timeFormat)}
              </strong>{' '}
              ({formatShortDate(effectiveNextTaraweeh.date)})
            </p>
          </div>
        ) : (
          <div className="bg-white p-6">
            <p className="text-xs font-medium text-[#565D5A]">Voice Alert Status</p>
            <div className="mt-2 flex items-center gap-2">
              {voiceActive ? (
                <Volume2 className="h-5 w-5 text-[#0F5132] shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="h-5 w-5 text-[#9A6B25] shrink-0" aria-hidden="true" />
              )}
              <span className="font-display text-2xl font-medium text-[#191C1B]">
                {voiceActive ? 'Enabled' : audioSnapshot.enabled ? 'Tap to Resume' : 'Disabled'}
              </span>
            </div>
            <p className="mt-2 text-xs text-[#565D5A]">
              {voiceActive
                ? 'Browser audio unlocked for this session'
                : 'Tap Enable Voice Alerts for live audio'}
            </p>
          </div>
        )}

        <div className="bg-white p-6">
          <p className="text-xs font-medium text-[#565D5A]">Notification Permission</p>
          <div className="mt-2 flex items-center gap-2">
            {pushState.permission === 'granted' && pushState.subscribed ? (
              <CheckCircle2 className="h-5 w-5 text-[#0F5132] shrink-0" aria-hidden="true" />
            ) : pushState.permission === 'denied' ? (
              <BellOff className="h-5 w-5 text-[#9A3412] shrink-0" aria-hidden="true" />
            ) : (
              <Bell className="h-5 w-5 text-[#9A6B25] shrink-0" aria-hidden="true" />
            )}
            <span className="font-display text-xl font-medium text-[#191C1B] truncate">
              {permLabel}
            </span>
          </div>
          <div className="mt-2">
            {pushState.permission !== 'granted' || !pushState.subscribed ? (
              <button
                type="button"
                disabled={pushState.busy || pushState.permission === 'unsupported'}
                onClick={pushState.subscribe}
                className="text-xs font-medium text-[#0F5132] underline underline-offset-4 hover:text-[#0A3622] disabled:opacity-50 cursor-pointer"
              >
                {pushState.busy ? 'Enabling...' : 'Enable Notifications'}
              </button>
            ) : (
              <button
                type="button"
                disabled={pushState.busy}
                onClick={() => pushState.sendTestPush(displayLang)}
                className="text-xs font-medium text-[#0F5132] underline underline-offset-4 hover:text-[#0A3622] disabled:opacity-50 cursor-pointer"
              >
                Send Test Push
              </button>
            )}
          </div>
        </div>
      </section>

      {/* LIVE PRAYER COUNTDOWN ENGINE + COMPLETE START / END / IQAMAH TABLE */}
      <section id="prayers" aria-label="Prayer start, end, and Iqamah times" className="space-y-6">
        {countdownFlags.showPrayerCountdowns && (
          <div className="rounded-xl border border-[#191C1B]/12 bg-white p-6 sm:p-7">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#191C1B]/8 pb-4">
              <div className="flex items-center gap-2 text-xs text-[#565D5A]">
                <Clock className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                <span>{labels.currentStatus}</span>
                <span aria-hidden="true">·</span>
                <span className={todaySched.source === 'approved' ? 'font-medium text-[#0F5132]' : 'font-medium text-[#9A6B25]'}>
                  {activeSourceLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{ps.asrMadhhab === 'hanafi' ? 'Hanafi Asr' : 'Standard Asr'}</span>
                {livePrayer.isBetweenPeriods && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{labels.intervalNote}</span>
                  </>
                )}
              </div>
              <span className="font-mono text-xs text-[#565D5A] tabular-nums">
                {localTodayDate} · {activeTimezone}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-4">
              <div>
                <p className="text-xs text-[#565D5A]">{labels.currentStatus}</p>
                <p className="font-display mt-1 text-3xl font-medium text-[#191C1B]">
                  {currentPrayerLabel}
                </p>
                <p className="mt-1 text-xs text-[#565D5A] tabular-nums">
                  {livePrayer.currentKey
                    ? `${formatTimeDisplay(todaySched.prayers[livePrayer.currentKey].start, timeFormat)} – ${formatTimeDisplay(todaySched.prayers[livePrayer.currentKey].end, timeFormat)}`
                    : labels.intervalNote}
                </p>
              </div>

              <div>
                <p className="text-xs text-[#565D5A]">{labels.elapsedLabel}</p>
                <p className="font-mono mt-1 text-3xl font-semibold text-[#191C1B] tabular-nums">
                  {formatDurationMs(livePrayer.elapsedMs)}
                </p>
                <p className="mt-1 text-xs text-[#565D5A]">Since period began</p>
              </div>

              <div>
                <p className="text-xs text-[#565D5A]">{labels.remainingLabel}</p>
                <p className="font-mono mt-1 text-3xl font-semibold text-[#9A6B25] tabular-nums">
                  {formatDurationMs(livePrayer.remainingMs)}
                </p>
                <p className="mt-1 text-xs text-[#565D5A]">Until current period ends</p>
              </div>

              <div>
                <p className="text-xs text-[#565D5A]">
                  {labels.nextPrayerLabel}: <strong className="text-[#0F5132]">{nextPrayerLabel}</strong>
                </p>
                <p className="font-mono mt-1 text-3xl font-semibold text-[#0F5132] tabular-nums">
                  {formatDurationMs(livePrayer.untilNextMs)}
                </p>
                <p className="mt-1 text-xs text-[#565D5A] tabular-nums">
                  Starts at {formatTimeDisplay(livePrayer.nextStartHHmm, timeFormat)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Complete Start / End / Separate Iqamah Table */}
        <div className="overflow-hidden rounded-xl border border-[#191C1B]/12 bg-white">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#191C1B]/10 px-6 py-5 bg-[#F8F6F1]/60">
            <div>
              <p className="text-xs text-[#565D5A]">
                {activeLocationLabel} ·{' '}
                <span className={todaySched.source === 'approved' ? 'text-[#0F5132] font-medium' : 'text-[#9A6B25] font-medium'}>
                  {activeSourceLabel} Schedule
                </span>
                {' · '}Method: {ps.method.toUpperCase()} ({ps.asrMadhhab === 'hanafi' ? 'Hanafi Asr' : 'Standard Asr'})
              </p>
              <h2 className="font-display mt-1 text-2xl font-medium text-[#191C1B]">
                Daily Prayer Start, End &amp; Iqamah Times
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#565D5A] tabular-nums">
              {todaySched.sunrise && (
                <span>
                  {labels.sunriseLabel}: <strong className="font-mono text-[#191C1B]">{formatTimeDisplay(todaySched.sunrise, timeFormat)}</strong>
                </span>
              )}
              {(todaySched.taraweehTime || ps.defaultTaraweehTime) && (
                <span>
                  {labels.taraweehLabel}:{' '}
                  <strong className="font-mono text-[#0F5132]">
                    {formatTimeDisplay(todaySched.taraweehTime || ps.defaultTaraweehTime, timeFormat)}
                  </strong>
                </span>
              )}
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1 font-medium text-[#0F5132] underline underline-offset-4 hover:text-[#0A3622] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Poster / Print
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#191C1B]/10 bg-[#F8F6F1] text-xs font-medium text-[#565D5A]">
                  <th className="px-6 py-3.5">{labels.prayerCol}</th>
                  <th className="px-6 py-3.5 text-right">{labels.startCol}</th>
                  <th className="px-6 py-3.5 text-right">{labels.endCol}</th>
                  <th className="px-6 py-3.5 text-right">{labels.iqamahCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#191C1B]/8">
                {PRAYER_ORDER.map((key) => {
                  const windowData = todaySched.prayers[key];
                  const isCurrent = livePrayer.currentKey === key;
                  const crossesMidnight =
                    hhmmToMinutes(windowData.end) <= hhmmToMinutes(windowData.start);
                  return (
                    <tr
                      key={key}
                      className={
                        isCurrent
                          ? 'bg-[#0F5132]/[0.07]'
                          : 'hover:bg-[#F8F6F1]/60 transition-colors'
                      }
                    >
                      <td className="px-6 py-4">
                        <span className="font-medium text-[#191C1B]">
                          {getPrayerDisplayName(key, 'en')}
                        </span>
                        <span className="ml-2 text-xs text-[#565D5A]">
                          {getPrayerDisplayName(key, 'bn')}
                        </span>
                        {isCurrent && (
                          <span className="ml-2 text-xs font-semibold text-[#0F5132]">
                            · Active
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-semibold text-[#191C1B] tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(windowData.start, timeFormat)}
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-[#565D5A] tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(windowData.end, timeFormat)}
                        {crossesMidnight && (
                          <span className="ml-1.5 text-[11px] font-sans text-[#9A6B25]">
                            ({labels.nextDayNote})
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-medium text-[#0F5132] tabular-nums whitespace-nowrap">
                        {windowData.iqamah ? formatTimeDisplay(windowData.iqamah, timeFormat) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[#191C1B]/8 bg-[#F8F6F1]/40 px-6 py-3 text-xs text-[#565D5A]">
            Prayer start/end windows denote the valid obligatory time range. Iqamah denotes the madrasa&apos;s congregational standing time and is maintained separately.
          </p>
        </div>
      </section>

      {/* Important Madrasa Notices & Announcements */}
      <section id="notices" className="space-y-5">
        <div className="border-b border-[#191C1B]/10 pb-4">
          <p className="text-xs text-[#565D5A]">Jamia Islamia Madinatul Uloom Kharibari</p>
          <h2 className="font-display mt-1 text-3xl font-medium text-[#191C1B]">
            Important Madrasa Notices
          </h2>
        </div>

        {state.notices.length === 0 ? (
          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-8 text-center text-sm text-[#565D5A]">
            No notices published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {state.notices.map((n) => (
              <article
                key={n.id}
                className="flex flex-col rounded-xl border border-[#191C1B]/10 bg-white p-6"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#565D5A]">
                  <span className="capitalize font-medium text-[#0F5132]">
                    {n.category === 'prayer'
                      ? 'Prayer Reminder'
                      : n.category === 'announcement'
                        ? 'Ramadan Announcement'
                        : 'Madrasa Notice'}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    {n.pinned && <Pin className="h-3 w-3 text-[#9A6B25]" aria-hidden="true" />}
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-display mt-2 text-xl font-medium text-[#191C1B]">{n.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#565D5A]">{n.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Dawn & Dusk Editorial Feature Pair */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-2 items-stretch">
        <article className="flex flex-col overflow-hidden rounded-xl border border-[#191C1B]/10 bg-white">
          <div className="aspect-[16/10] w-full overflow-hidden bg-[#EFECE5]">
            <img
              src={SEHRI_IMG}
              alt="Pre-dawn Suhoor water pitcher and dates resting on limestone before sunrise"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-1 flex-col p-7">
            <div className="text-xs text-[#565D5A]">
              Sehri Schedule · {state.settings.sehriAlertsEnabled ? 'Active' : 'Paused'} · 25, 10, 5, 0 min
            </div>
            <h2 className="font-display mt-2 text-2xl font-medium text-[#191C1B]">
              Automatic Pre-Dawn Reminders
            </h2>
            <p
              dir={LANGUAGE_META[displayLang].dir}
              className="mt-3 flex-1 text-sm leading-relaxed text-[#565D5A]"
            >
              “{sampleSehriRule?.messages[displayLang] || sampleSehriRule?.messages.bn}”
            </p>
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#191C1B]/8 pt-4">
              <span className="text-xs text-[#565D5A] tabular-nums">
                Ends {formatTimeDisplay(effectiveNextSehri?.timeHHmm, timeFormat)}
              </span>
              {sampleSehriRule && (
                <button
                  type="button"
                  onClick={() =>
                    onPreviewAlert(
                      {
                        key: `preview-${sampleSehriRule.id}`,
                        date: localTodayDate,
                        ramadanDay: effectiveNextSehri?.ramadanDay || 1,
                        ruleId: sampleSehriRule.id,
                        eventType: 'sehri',
                        minutesBefore: sampleSehriRule.minutesBefore,
                        targetTimeHHmm: effectiveNextSehri?.timeHHmm || '05:00',
                        fireTimeHHmm: effectiveNextSehri?.timeHHmm || '04:50',
                        fireTimestamp: Date.now(),
                        language: displayLang,
                        text: sampleSehriRule.messages[displayLang],
                        audioUrl: sampleSehriRule.audioFiles?.[displayLang]
                          ? `/api/audio/file/${encodeURIComponent(sampleSehriRule.audioFiles[displayLang]!)}`
                          : null,
                        audioSource: sampleSehriRule.audioFiles?.[displayLang] ? 'upload' : 'tts',
                        playAdhanAfter: false,
                        adhanUrl: null,
                        fired: false,
                        isOverride: false,
                        label: sampleSehriRule.label,
                      },
                      displayLang
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5132] hover:text-[#0A3622] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview Voice
                </button>
              )}
            </div>
          </div>
        </article>

        <article className="flex flex-col overflow-hidden rounded-xl border border-[#191C1B]/10 bg-white">
          <div className="aspect-[16/10] w-full overflow-hidden bg-[#EFECE5]">
            <img
              src={IFTAR_IMG}
              alt="Medjool dates and cool glass of water in golden sunset light by a mashrabiya window"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-1 flex-col p-7">
            <div className="text-xs text-[#565D5A]">
              Iftar &amp; Adhan · {state.settings.iftarAlertsEnabled ? 'Active' : 'Paused'} · 30, 15, 5, 0 min
            </div>
            <h2 className="font-display mt-2 text-2xl font-medium text-[#191C1B]">
              Iftar Countdown &amp; Maghrib Adhan
            </h2>
            <p
              dir={LANGUAGE_META[displayLang].dir}
              className="mt-3 flex-1 text-sm leading-relaxed text-[#565D5A]"
            >
              “{sampleIftarRule?.messages[displayLang] || sampleIftarRule?.messages.bn}”
            </p>
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#191C1B]/8 pt-4">
              <span className="text-xs text-[#565D5A] tabular-nums">
                {state.settings.adhanAudioLabel
                  ? `Adhan: ${state.settings.adhanAudioLabel}`
                  : 'Default sanctuary cue (upload MP3 in Admin)'}
              </span>
              <button
                type="button"
                onClick={() => onTestIftarSequence(displayLang)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5132] hover:text-[#0A3622] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Play Sequence
              </button>
            </div>
          </div>
        </article>
      </section>

      {/* Today's Automated Voice Schedule */}
      <section id="today" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#191C1B]/10 pb-5">
          <div>
            <p className="text-xs text-[#565D5A]">
              Daily Schedule · {formatShortDate(state.todayDate)} · {state.settings.timezone}
            </p>
            <h2 className="font-display mt-1 text-3xl font-medium text-[#191C1B]">
              Today&apos;s Announcement Queue
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Preview announcement language"
            className="inline-flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1 self-start sm:self-auto"
          >
            {(['bn', 'ar', 'ur', 'en'] as VoiceLanguage[]).map((code) => (
              <button
                key={code}
                role="tab"
                type="button"
                aria-selected={displayLang === code}
                onClick={() => setDisplayLang(code)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  displayLang === code
                    ? 'bg-white text-[#191C1B] shadow-sm'
                    : 'text-[#565D5A] hover:text-[#191C1B]'
                }`}
              >
                {LANGUAGE_META[code].nativeName}
              </button>
            ))}
          </div>
        </div>

        {state.todaySchedule.length === 0 ? (
          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-10 text-center">
            <p className="font-display text-xl text-[#191C1B]">No alerts scheduled for today</p>
            <p className="mt-2 text-sm text-[#565D5A]">
              Alerts may be paused for this date or today is outside the active Ramadan timetable. Please check back once the madrasa publishes today&apos;s schedule.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#191C1B]/10 rounded-xl border border-[#191C1B]/10 bg-white">
            {state.todaySchedule.map((item) => {
              const ruleMatch = state.settings.rules.find((r) => r.id === item.ruleId);
              const displayedText = ruleMatch?.messages[displayLang] || item.text;
              const isPast = item.fireTimestamp < nowMs;
              return (
                <div
                  key={item.key}
                  className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F8F6F1]/70 transition-colors"
                >
                  <div className="flex items-start gap-5 min-w-0 flex-1">
                    <div className="w-24 sm:w-28 shrink-0 pt-0.5">
                      <span className="font-mono text-sm sm:text-base font-semibold text-[#191C1B] tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(item.fireTimeHHmm, timeFormat)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#565D5A]">
                        <span className="font-medium text-[#191C1B]">
                          {item.eventType === 'sehri' ? 'Sehri' : 'Iftar'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.minutesBefore === 0 ? 'Exact Time' : `${item.minutesBefore} min prior`}</span>
                        {item.playAdhanAfter && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#0F5132] font-medium">Followed by Maghrib Adhan</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{item.audioSource === 'upload' ? 'Custom MP3' : 'Natural TTS'}</span>
                        {item.fired ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#0F5132]">Dispatched</span>
                          </>
                        ) : isPast ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Passed</span>
                          </>
                        ) : null}
                      </div>
                      <p
                        dir={LANGUAGE_META[displayLang].dir}
                        className="mt-1.5 text-sm leading-relaxed text-[#565D5A]"
                      >
                        {displayedText}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPreviewAlert(item, displayLang)}
                    className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Listen
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Personal Ramadan Settings (Device-local, read-only toward official data) */}
      {personalPrefs && (
        <PersonalPreferencesPanel
          prefs={personalPrefs}
          officialPrayer={ps}
          savedAt={personalSavedAt}
          nowMs={nowMs}
          pushState={pushState}
          onUpdate={onUpdatePersonalPrefs}
          onSaveExplicit={onSavePersonalPrefs}
          onToggleInterval={onTogglePersonalInterval}
          onToggleCategory={onTogglePersonalCategory}
          onReset={onResetPersonalPrefs}
          onVolumeChange={onPersonalVolumeChange}
        />
      )}

      {/* Honest Push vs Autoplay & PWA Install Explanation */}
      <section
        id="setup"
        className="grid grid-cols-1 gap-0 overflow-hidden rounded-2xl border border-[#191C1B]/10 bg-white lg:grid-cols-12 items-stretch"
      >
        <div className="lg:col-span-5 bg-[#EFECE5] min-h-[260px]">
          <img
            src={DOME_IMG}
            alt="Minimalist contemporary prayer hall dome with fluted oak acoustic latticework"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <p className="text-xs text-[#565D5A]">Push Notifications vs. Automatic Audio</p>
          <h2 className="font-display mt-2 text-3xl font-medium text-[#191C1B]">
            Installable PWA &amp; Background Limits
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#565D5A]">
            Server-scheduled <strong className="text-[#191C1B]">Web Push notifications</strong> deliver
            Sehri, Iftar, prayer, and madrasa notice alerts even when the app is closed. However, a
            standard PWA <strong className="text-[#191C1B]">cannot guarantee automatic background Adhan audio</strong> when
            your phone is locked or asleep due to Android, iOS, and browser autoplay restrictions.
          </p>

          <dl className="mt-6 divide-y divide-[#191C1B]/10 border-t border-b border-[#191C1B]/10 text-sm">
            <div className="flex items-start gap-3 py-3">
              <Bell className="mt-0.5 h-4 w-4 text-[#0F5132] shrink-0" aria-hidden="true" />
              <div>
                <dt className="font-medium text-[#191C1B]">Reliable Push Alerts</dt>
                <dd className="text-[#565D5A]">
                  Sent by the server scheduler for Sehri, Iftar, prayer times, and urgent madrasa notices.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 py-3">
              <ShieldAlert className="mt-0.5 h-4 w-4 text-[#9A6B25] shrink-0" aria-hidden="true" />
              <div>
                <dt className="font-medium text-[#191C1B]">Foreground Voice &amp; Adhan Queue</dt>
                <dd className="text-[#565D5A]">
                  Tap Enable Voice Alerts once per session so the sequential announcement and Adhan audio queue can play while the portal is open.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 py-3">
              <Smartphone className="mt-0.5 h-4 w-4 text-[#0F5132] shrink-0" aria-hidden="true" />
              <div>
                <dt className="font-medium text-[#191C1B]">Standalone Home Screen Experience</dt>
                <dd className="text-[#565D5A]">
                  Installing the PWA caches essential pages and the latest downloaded timetable for instant offline viewing on mobile devices.
                </dd>
              </div>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <PWAInstallButton
              variant="solid"
              appName={state.pwaConfig.appName}
              enabled={state.pwaConfig.installPromptEnabled}
            />
            {pushState.subscribed ? (
              <button
                type="button"
                disabled={pushState.busy}
                onClick={() => pushState.sendTestPush(displayLang)}
                className="rounded-lg border border-[#191C1B]/20 px-4 py-2 text-sm font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                Send Test Push
              </button>
            ) : (
              <button
                type="button"
                disabled={pushState.busy || pushState.permission === 'unsupported'}
                onClick={pushState.subscribe}
                className="rounded-lg border border-[#191C1B]/20 px-4 py-2 text-sm font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {pushState.busy ? 'Enabling...' : 'Enable Notifications'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 30-Day Ramadan Timetable */}
      <section id="timetable" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#191C1B]/10 pb-5">
          <div>
            <p className="text-xs text-[#565D5A]">
              Approved Calendar · {state.timetable.length} Days · Cached for Offline Viewing
            </p>
            <h2 className="font-display mt-1 text-3xl font-medium text-[#191C1B]">
              Ramadan Sehri &amp; Iftar Timetable
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1 self-start sm:self-auto">
            {(
              [
                ['all', 'All Days'],
                ['upcoming', 'Upcoming'],
                ['overrides', 'Custom Schedules'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTimetableFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timetableFilter === key
                    ? 'bg-white text-[#191C1B] shadow-sm'
                    : 'text-[#565D5A] hover:text-[#191C1B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#191C1B]/10 bg-white">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#191C1B]/10 bg-[#F8F6F1] text-xs font-medium text-[#565D5A]">
                <th className="px-5 py-3.5">Ramadan</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Sehri Ends</th>
                <th className="px-5 py-3.5 text-right">Iftar Time</th>
                <th className="px-5 py-3.5">Status / Schedule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#191C1B]/8">
              {filteredTimetable.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-[#565D5A]">
                    No timetable days match this filter yet.
                  </td>
                </tr>
              ) : (
                filteredTimetable.map((row) => {
                  const isToday = row.date === localTodayDate;
                  const override = state.settings.dateOverrides[row.date];
                  const prayerApproved = Boolean(state.dailyPrayerSchedules[row.date]);
                  return (
                    <tr
                      key={row.date}
                      className={isToday ? 'bg-[#0F5132]/[0.06]' : 'hover:bg-[#F8F6F1]/60 transition-colors'}
                    >
                      <td className="px-5 py-3 font-medium text-[#191C1B] tabular-nums">
                        Day {row.day}
                        {isToday && (
                          <span className="ml-2 text-xs font-normal text-[#0F5132]">· Today</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-[#565D5A] tabular-nums">
                        {formatShortDate(row.date)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-medium text-[#191C1B] tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(row.sehriEnd, timeFormat)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-medium text-[#0F5132] tabular-nums whitespace-nowrap">
                        {formatTimeDisplay(row.iftarTime, timeFormat)}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#565D5A]">
                        {prayerApproved && (
                          <span className="font-medium text-[#0F5132]">Approved Prayers · </span>
                        )}
                        {override
                          ? override.enabled === false
                            ? 'Paused for date'
                            : `Custom (${override.language ? LANGUAGE_META[override.language].name : 'Default'}${override.note ? ` · ${override.note}` : ''})`
                          : `Standard · ${LANGUAGE_META[state.settings.defaultLanguage].name}`}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <PublicGuidanceSections
        portalInfo={state.portalInfo}
        ramadanDay={state.nextIftar?.ramadanDay ?? state.nextSehri?.ramadanDay ?? 1}
        language={displayLang}
      />

      <TimetableShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        appName={state.pwaConfig.appName}
        locationLabel={activeLocationLabel}
        timezone={activeTimezone}
        timeFormat={timeFormat}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
        bengaliDate={bengaliDate}
        schedule={todaySched}
        banglaAdjustment={effectiveBanglaOffset}
        hijriAdjustment={effectiveHijriOffset}
        sourceLabel={activeSourceLabel}
        moonSightingConfirmed={ps.moonSightingConfirmed && !personalPrefs?.usePersonalHijriOffset}
      />
    </div>
  );
};
