import { useCallback, useEffect, useState } from 'react';
import { formatTime12hFromDate } from '../lib/calendar';
import { formatLocationSummary } from '../lib/locations';
import type {
  PersonalPreferences,
  PrayerSettings,
  PushCategory,
  VoiceSettings,
} from '../types';

const STORAGE_KEY = 'jamia_ramadan_personal_prefs_v2';
const TIME_FORMAT_MIGRATION_KEY = 'jamia_ramadan_time_format_12h_default_v1';

export function buildDefaultPreferences(
  official: VoiceSettings,
  officialPrayer?: PrayerSettings | null
): PersonalPreferences {
  const country = officialPrayer?.country ?? 'India';
  const state = officialPrayer?.state ?? 'West Bengal';
  const district = officialPrayer?.district ?? 'Darjeeling';
  const city = officialPrayer?.city ?? 'Kharibari';
  const area = officialPrayer?.area ?? 'Jamia Islamia Area';
  const timezone = officialPrayer?.timezone ?? official.timezone ?? 'Asia/Kolkata';
  const latitude = officialPrayer?.latitude ?? 26.5646;
  const longitude = officialPrayer?.longitude ?? 88.1449;
  const summary = formatLocationSummary({ area, city, state, country });

  return {
    locationLabel: summary || 'Kharibari, West Bengal, India',
    selectedLocation: {
      source: 'preset',
      country,
      state,
      district,
      city,
      area,
      latitude,
      longitude,
      timezone,
    },
    usePersonalLocation: false,
    timeFormat: '12h',
    banglaDateAdjustment: 0,
    hijriDateAdjustment: 0,
    usePersonalBanglaOffset: false,
    usePersonalHijriOffset: false,
    hijriMethod: officialPrayer?.hijriMethod ?? 'local_moon_sighting',
    language: official.defaultLanguage,
    sehriAlertsEnabled: official.sehriAlertsEnabled,
    iftarAlertsEnabled: official.iftarAlertsEnabled,
    sehriIntervals: [25, 10, 5, 0],
    iftarIntervals: [30, 15, 5, 0],
    adhanEnabled: official.autoAdhanEnabled,
    volume: official.volume,
    pushCategories: {
      sehri: true,
      iftar: true,
      prayer: true,
      notice: true,
      announcement: true,
    },
  };
}

export function usePersonalPreferences(
  officialSettings: VoiceSettings | null,
  officialPrayer: PrayerSettings | null
) {
  const [prefs, setPrefs] = useState<PersonalPreferences | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!officialSettings) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersonalPreferences>;
        const defaults = buildDefaultPreferences(officialSettings, officialPrayer);
        const clampedBangla = Math.max(-2, Math.min(2, Math.round(Number(parsed.banglaDateAdjustment ?? 0))));
        const clampedHijri = Math.max(-2, Math.min(2, Math.round(Number(parsed.hijriDateAdjustment ?? 0))));
        const alreadyMigrated = window.localStorage.getItem(TIME_FORMAT_MIGRATION_KEY) === '1';
        const effectiveTimeFormat = alreadyMigrated
          ? (parsed.timeFormat === '24h' ? '24h' : '12h')
          : '12h';
        const nextPrefs: PersonalPreferences = {
          ...defaults,
          ...parsed,
          timeFormat: effectiveTimeFormat,
          selectedLocation: {
            ...defaults.selectedLocation,
            ...(parsed.selectedLocation ?? {}),
          },
          banglaDateAdjustment: Number.isFinite(clampedBangla) ? clampedBangla : 0,
          hijriDateAdjustment: Number.isFinite(clampedHijri) ? clampedHijri : 0,
          sehriIntervals: Array.isArray(parsed.sehriIntervals)
            ? parsed.sehriIntervals
            : defaults.sehriIntervals,
          iftarIntervals: Array.isArray(parsed.iftarIntervals)
            ? parsed.iftarIntervals
            : defaults.iftarIntervals,
          pushCategories: {
            ...defaults.pushCategories,
            ...(parsed.pushCategories ?? {}),
          },
        };
        if (!alreadyMigrated) {
          window.localStorage.setItem(TIME_FORMAT_MIGRATION_KEY, '1');
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPrefs));
        }
        setPrefs(nextPrefs);
        return;
      }
    } catch {
      // ignore corrupted storage
    }
    try {
      window.localStorage.setItem(TIME_FORMAT_MIGRATION_KEY, '1');
    } catch {
      // ignore
    }
    setPrefs(buildDefaultPreferences(officialSettings, officialPrayer));
  }, [officialSettings?.defaultLanguage, officialPrayer?.timezone]);

  const persist = useCallback((next: PersonalPreferences) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSavedAt(formatTime12hFromDate(Date.now()));
    } catch {
      // storage quota full or unavailable
    }
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: PersonalPreferences) => PersonalPreferences) => {
      setPrefs((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const saveExplicit = useCallback(
    (next: PersonalPreferences) => {
      const clamped: PersonalPreferences = {
        ...next,
        banglaDateAdjustment: Math.max(-2, Math.min(2, Math.round(next.banglaDateAdjustment || 0))),
        hijriDateAdjustment: Math.max(-2, Math.min(2, Math.round(next.hijriDateAdjustment || 0))),
      };
      setPrefs(clamped);
      persist(clamped);
    },
    [persist]
  );

  const toggleInterval = useCallback(
    (type: 'sehri' | 'iftar', minutes: number) => {
      updatePrefs((prev) => {
        const key = type === 'sehri' ? 'sehriIntervals' : 'iftarIntervals';
        const current = prev[key];
        const exists = current.includes(minutes);
        const nextList = exists
          ? current.filter((m) => m !== minutes)
          : [...current, minutes].sort((a, b) => b - a);
        return { ...prev, [key]: nextList };
      });
    },
    [updatePrefs]
  );

  const toggleCategory = useCallback(
    (category: PushCategory) => {
      updatePrefs((prev) => ({
        ...prev,
        pushCategories: {
          ...prev.pushCategories,
          [category]: !prev.pushCategories[category],
        },
      }));
    },
    [updatePrefs]
  );

  const resetToDefaults = useCallback(() => {
    if (!officialSettings) return;
    const defaults = buildDefaultPreferences(officialSettings, officialPrayer);
    persist(defaults);
    setPrefs(defaults);
  }, [officialSettings, officialPrayer, persist]);

  return {
    prefs,
    savedAt,
    updatePrefs,
    saveExplicit,
    toggleInterval,
    toggleCategory,
    resetToDefaults,
  };
}
