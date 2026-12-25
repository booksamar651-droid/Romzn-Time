import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Clock,
  Globe,
  LocateFixed,
  MapPin,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import type { NotificationPermState } from '../hooks/usePushNotifications';
import {
  formatBengaliDate,
  formatGregorianDate,
  formatHijriDate,
  formatLiveClockInZone,
  getTimezoneStatus,
} from '../lib/calendar';
import {
  ALL_IANA_TIMEZONES,
  findNearestLocation,
  formatLocationSummary,
  getAreas,
  getCities,
  getCountries,
  getDistricts,
  getStates,
} from '../lib/locations';
import {
  LANGUAGE_META,
  type HijriCalendarMethod,
  type PersonalPreferences,
  type PrayerSettings,
  type PushCategory,
  type TimeFormat,
  type VoiceLanguage,
} from '../types';

interface PersonalPreferencesPanelProps {
  prefs: PersonalPreferences;
  officialPrayer: PrayerSettings;
  savedAt: string | null;
  nowMs: number;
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
  onUpdate: (updater: (prev: PersonalPreferences) => PersonalPreferences) => void;
  onSaveExplicit: (next: PersonalPreferences) => void;
  onToggleInterval: (type: 'sehri' | 'iftar', minutes: number) => void;
  onToggleCategory: (category: PushCategory) => void;
  onReset: () => void;
  onVolumeChange: (val: number) => void;
}

const SEHRI_CHOICES = [25, 10, 5, 0];
const IFTAR_CHOICES = [30, 15, 5, 0];
const ADJ_OPTIONS = [-2, -1, 0, 1, 2];

const CATEGORY_LABELS: { id: PushCategory; label: string }[] = [
  { id: 'sehri', label: 'Sehri Reminders' },
  { id: 'iftar', label: 'Iftar Reminders' },
  { id: 'prayer', label: 'Prayer Time Reminders' },
  { id: 'notice', label: 'Madrasa Notices' },
  { id: 'announcement', label: 'Ramadan Announcements' },
];

export const PersonalPreferencesPanel: React.FC<PersonalPreferencesPanelProps> = ({
  prefs,
  officialPrayer,
  savedAt,
  nowMs,
  pushState,
  onUpdate,
  onSaveExplicit,
  onToggleInterval,
  onToggleCategory,
  onReset,
  onVolumeChange,
}) => {
  const [gpsStatus, setGpsStatus] = useState<{ type: 'idle' | 'loading' | 'ok' | 'err'; message: string }>({
    type: 'idle',
    message: '',
  });
  const [saveToast, setSaveToast] = useState(false);

  const loc = prefs.selectedLocation;
  const countries = useMemo(() => getCountries(), []);
  const states = useMemo(() => getStates(loc.country), [loc.country]);
  const districts = useMemo(() => getDistricts(loc.country, loc.state), [loc.country, loc.state]);
  const cities = useMemo(
    () => getCities(loc.country, loc.state, loc.district),
    [loc.country, loc.state, loc.district]
  );
  const areas = useMemo(
    () => getAreas(loc.country, loc.state, loc.district, loc.city),
    [loc.country, loc.state, loc.district, loc.city]
  );

  // Sync draft save feedback banner
  useEffect(() => {
    if (!saveToast) return;
    const t = setTimeout(() => setSaveToast(false), 3000);
    return () => clearTimeout(t);
  }, [saveToast]);

  const effectiveTz = prefs.usePersonalLocation ? loc.timezone : officialPrayer.timezone;
  const tzInfo = useMemo(() => getTimezoneStatus(nowMs, effectiveTz), [Math.floor(nowMs / 30000), effectiveTz]);
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const localClock = formatLiveClockInZone(nowMs, effectiveTz, prefs.timeFormat, true);
  const deviceClock = formatLiveClockInZone(nowMs, deviceTz, prefs.timeFormat, false);

  const effectiveBanglaOffset = prefs.usePersonalBanglaOffset
    ? prefs.banglaDateAdjustment
    : officialPrayer.bengaliOffsetDays;
  const effectiveHijriOffset = prefs.usePersonalHijriOffset
    ? prefs.hijriDateAdjustment
    : officialPrayer.hijriOffsetDays;

  const previewGregorian = useMemo(
    () => formatGregorianDate(nowMs, effectiveTz, prefs.language),
    [Math.floor(nowMs / 60000), effectiveTz, prefs.language]
  );
  const previewBangla = useMemo(
    () => formatBengaliDate(nowMs, effectiveTz, effectiveBanglaOffset, prefs.language),
    [Math.floor(nowMs / 60000), effectiveTz, effectiveBanglaOffset, prefs.language]
  );
  const previewHijri = useMemo(
    () =>
      formatHijriDate(nowMs, effectiveTz, effectiveHijriOffset, prefs.language, undefined, {
        method: prefs.usePersonalHijriOffset ? prefs.hijriMethod : officialPrayer.hijriMethod,
        officialRamadanStartDate: officialPrayer.officialRamadanStartDate,
        moonSightingConfirmed: officialPrayer.moonSightingConfirmed,
        applyOfficialStart: !prefs.usePersonalHijriOffset && !prefs.usePersonalLocation,
      }),
    [
      Math.floor(nowMs / 60000),
      effectiveTz,
      effectiveHijriOffset,
      prefs.language,
      prefs.usePersonalHijriOffset,
      prefs.hijriMethod,
      prefs.usePersonalLocation,
      officialPrayer.hijriMethod,
      officialPrayer.officialRamadanStartDate,
      officialPrayer.moonSightingConfirmed,
    ]
  );

  const applyLocationSelection = (nextLoc: PersonalPreferences['selectedLocation']) => {
    const label = formatLocationSummary(nextLoc);
    onUpdate((prev) => ({
      ...prev,
      usePersonalLocation: true,
      selectedLocation: nextLoc,
      locationLabel: label || prev.locationLabel,
    }));
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus({ type: 'err', message: 'GPS geolocation is not supported in this browser.' });
      return;
    }
    setGpsStatus({ type: 'loading', message: 'Detecting current GPS coordinates...' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const { entry, distanceKm } = findNearestLocation(latitude, longitude);
        const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone || entry.timezone;
        // Prefer nearest known city's IANA timezone when within 300km, otherwise device timezone
        const resolvedTz = distanceKm <= 300 ? entry.timezone : deviceZone;
        applyLocationSelection({
          source: 'gps',
          country: entry.country,
          state: entry.state,
          district: entry.district,
          city: entry.city,
          area: `GPS Near ${entry.area}`,
          latitude: Number(latitude.toFixed(4)),
          longitude: Number(longitude.toFixed(4)),
          timezone: resolvedTz,
        });
        setGpsStatus({
          type: 'ok',
          message: `Matched ${entry.city}, ${entry.state} (${Math.round(distanceKm)} km) · ${resolvedTz}`,
        });
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow location access or choose manually below.'
            : 'Could not read GPS signal. Please select your area manually.';
        setGpsStatus({ type: 'err', message: msg });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  return (
    <section id="personal" className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#191C1B]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-[#565D5A]">
            Personal Device Settings · Never alters official madrasa dates or timetable
            {savedAt ? ` · Saved ${savedAt}` : ''}
          </p>
          <h2 className="font-display mt-1 flex items-center gap-2.5 text-3xl font-medium text-[#191C1B]">
            <SlidersHorizontal className="h-6 w-6 text-[#0F5132]" aria-hidden="true" />
            Smart Location, Timezone &amp; Date Settings
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onSaveExplicit(prefs);
              setSaveToast(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saveToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {saveToast ? 'Settings Saved' : 'Save Settings'}
          </button>
          <button
            type="button"
            onClick={() => {
              onReset();
              setGpsStatus({ type: 'idle', message: '' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Default
          </button>
        </div>
      </div>

      {/* Live Settings Preview Strip */}
      <div className="rounded-xl border border-[#0F5132]/20 bg-[#0F5132]/[0.04] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0F5132]/15 pb-3">
          <p className="text-xs font-semibold text-[#0F5132]">Live Settings Preview</p>
          <span className="font-mono text-xs text-[#565D5A] tabular-nums">
            {tzInfo.offsetLabel} ({tzInfo.zoneAbbr}){tzInfo.isDstActive ? ' · DST Active' : ''}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          <div>
            <span className="text-[#565D5A]">Selected Location</span>
            <p className="mt-0.5 font-semibold text-[#191C1B]">
              {prefs.usePersonalLocation
                ? `${loc.city}, ${loc.state}`
                : `${officialPrayer.city}, ${officialPrayer.state} (Official)`}
            </p>
          </div>
          <div>
            <span className="text-[#565D5A]">Timezone &amp; Local Time</span>
            <p className="mt-0.5 font-mono font-semibold text-[#0F5132] tabular-nums">
              {localClock} · {effectiveTz}
            </p>
          </div>
          <div>
            <span className="text-[#565D5A]">Time Format</span>
            <p className="mt-0.5 font-semibold text-[#191C1B]">
              {prefs.timeFormat === '12h' ? '12-Hour (AM/PM)' : '24-Hour (HH:mm)'}
            </p>
          </div>
          <div>
            <span className="text-[#565D5A]">
              Bangla Date ({prefs.usePersonalBanglaOffset ? 'Personal' : 'Official'}{' '}
              {effectiveBanglaOffset >= 0 ? `+${effectiveBanglaOffset}` : effectiveBanglaOffset}d)
            </span>
            <p className="mt-0.5 font-medium text-[#191C1B] truncate">{previewBangla}</p>
          </div>
          <div>
            <span className="text-[#565D5A]">
              Hijri Date ({prefs.usePersonalHijriOffset ? 'Personal' : 'Official'}{' '}
              {effectiveHijriOffset >= 0 ? `+${effectiveHijriOffset}` : effectiveHijriOffset}d)
            </span>
            <p className="mt-0.5 font-medium text-[#0F5132] truncate">{previewHijri}</p>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-[#565D5A]">
          Gregorian: {previewGregorian}
          {tzInfo.deviceDiffers
            ? ` · Showing selected location time (your device timezone is ${deviceTz}: ${deviceClock}).`
            : ' · Matches your device timezone.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: A. Location, F. GPS, B. Timezone, C. Time Format, D. Bangla, E. Hijri */}
        <div className="lg:col-span-8 space-y-6">
          {/* A. Location Settings & F. GPS Location Settings */}
          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#191C1B]/8 pb-4">
              <div className="flex items-center gap-2 text-[#0F5132]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-medium text-[#191C1B]">
                  A. Location &amp; F. GPS Settings
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={gpsStatus.type === 'loading'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A3622] cursor-pointer disabled:opacity-50"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  {gpsStatus.type === 'loading' ? 'Locating...' : 'Use GPS Location'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      usePersonalLocation: false,
                      selectedLocation: {
                        source: 'preset',
                        country: officialPrayer.country,
                        state: officialPrayer.state,
                        district: officialPrayer.district,
                        city: officialPrayer.city,
                        area: officialPrayer.area,
                        latitude: officialPrayer.latitude,
                        longitude: officialPrayer.longitude,
                        timezone: officialPrayer.timezone,
                      },
                      locationLabel: officialPrayer.locationLabel,
                    }))
                  }
                  className="rounded-lg border border-[#191C1B]/15 px-3 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
                >
                  Use Madrasa Official
                </button>
              </div>
            </div>

            {gpsStatus.message && (
              <p
                className={`text-xs font-medium ${
                  gpsStatus.type === 'err' ? 'text-[#9A3412]' : 'text-[#0F5132]'
                }`}
              >
                {gpsStatus.message}
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Country</label>
                <select
                  value={loc.country}
                  onChange={(e) => {
                    const c = e.target.value;
                    const s = getStates(c)[0] ?? '';
                    const d = getDistricts(c, s)[0] ?? '';
                    const ct = getCities(c, s, d)[0] ?? '';
                    const a = getAreas(c, s, d, ct)[0];
                    if (a) {
                      applyLocationSelection({
                        source: 'preset',
                        country: a.country,
                        state: a.state,
                        district: a.district,
                        city: a.city,
                        area: a.area,
                        latitude: a.latitude,
                        longitude: a.longitude,
                        timezone: a.timezone,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                >
                  {countries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">State / Division</label>
                <select
                  value={loc.state}
                  onChange={(e) => {
                    const s = e.target.value;
                    const d = getDistricts(loc.country, s)[0] ?? '';
                    const ct = getCities(loc.country, s, d)[0] ?? '';
                    const a = getAreas(loc.country, s, d, ct)[0];
                    if (a) {
                      applyLocationSelection({
                        source: 'preset',
                        country: a.country,
                        state: a.state,
                        district: a.district,
                        city: a.city,
                        area: a.area,
                        latitude: a.latitude,
                        longitude: a.longitude,
                        timezone: a.timezone,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                >
                  {states.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">District</label>
                <select
                  value={loc.district}
                  onChange={(e) => {
                    const d = e.target.value;
                    const ct = getCities(loc.country, loc.state, d)[0] ?? '';
                    const a = getAreas(loc.country, loc.state, d, ct)[0];
                    if (a) {
                      applyLocationSelection({
                        source: 'preset',
                        country: a.country,
                        state: a.state,
                        district: a.district,
                        city: a.city,
                        area: a.area,
                        latitude: a.latitude,
                        longitude: a.longitude,
                        timezone: a.timezone,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">City / Town</label>
                <select
                  value={loc.city}
                  onChange={(e) => {
                    const ct = e.target.value;
                    const a = getAreas(loc.country, loc.state, loc.district, ct)[0];
                    if (a) {
                      applyLocationSelection({
                        source: 'preset',
                        country: a.country,
                        state: a.state,
                        district: a.district,
                        city: a.city,
                        area: a.area,
                        latitude: a.latitude,
                        longitude: a.longitude,
                        timezone: a.timezone,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                >
                  {cities.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Village / Area</label>
                <select
                  value={areas.some((a) => a.area === loc.area) ? loc.area : '__custom__'}
                  onChange={(e) => {
                    const match = areas.find((a) => a.area === e.target.value);
                    if (match) {
                      applyLocationSelection({
                        source: 'preset',
                        country: match.country,
                        state: match.state,
                        district: match.district,
                        city: match.city,
                        area: match.area,
                        latitude: match.latitude,
                        longitude: match.longitude,
                        timezone: match.timezone,
                      });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.area}>
                      {a.area}
                    </option>
                  ))}
                  {!areas.some((a) => a.area === loc.area) && (
                    <option value="__custom__">{loc.area}</option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#565D5A]">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={loc.latitude}
                    onChange={(e) =>
                      applyLocationSelection({
                        ...loc,
                        source: 'custom',
                        latitude: Math.max(-65, Math.min(65, Number(e.target.value) || 0)),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#565D5A]">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={loc.longitude}
                    onChange={(e) =>
                      applyLocationSelection({
                        ...loc,
                        source: 'custom',
                        longitude: Math.max(-180, Math.min(180, Number(e.target.value) || 0)),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* B. Timezone Settings & C. Time Format Settings */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#0F5132]">
                <Globe className="h-4 w-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-medium text-[#191C1B]">
                  B. Timezone Settings
                </h3>
              </div>
              <select
                value={loc.timezone}
                onChange={(e) =>
                  applyLocationSelection({
                    ...loc,
                    timezone: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
              >
                {ALL_IANA_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <p className="text-xs leading-relaxed text-[#565D5A]">
                All prayer times, Sehri, Iftar, sunrise, and live clocks calculate strictly in the selected IANA timezone with automatic Daylight Saving Time (DST) handling.
              </p>
            </div>

            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#0F5132]">
                <Clock className="h-4 w-4" aria-hidden="true" />
                <h3 className="font-display text-lg font-medium text-[#191C1B]">
                  C. Time Format Settings
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['12h', '12-Hour', '04:30 AM · 01:30 PM'],
                    ['24h', '24-Hour', '04:30 · 13:30'],
                  ] as [TimeFormat, string, string][]
                ).map(([fmt, title, ex]) => {
                  const active = prefs.timeFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => onUpdate((prev) => ({ ...prev, timeFormat: fmt }))}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0F5132] bg-[#0F5132] text-white'
                          : 'border-[#191C1B]/15 bg-[#F8F6F1] text-[#191C1B] hover:bg-[#EFECE5]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{title}</p>
                      <p className={`mt-1 font-mono text-[11px] tabular-nums ${active ? 'text-[#E8C97E]' : 'text-[#565D5A]'}`}>
                        {ex}
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#565D5A]">
                Applies across website, prayer timetable, countdowns, poster PNG, PDF, print, and share text.
              </p>
            </div>
          </div>

          {/* D. Bengali Calendar Adjustment & E. Hijri Calendar Adjustment */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#0F5132]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <h3 className="font-display text-lg font-medium text-[#191C1B]">
                    D. Bengali Date Adjustment
                  </h3>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#565D5A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.usePersonalBanglaOffset}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        usePersonalBanglaOffset: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-[#0F5132]"
                  />
                  Personal override
                </label>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {ADJ_OPTIONS.map((d) => {
                  const active = prefs.usePersonalBanglaOffset
                    ? prefs.banglaDateAdjustment === d
                    : officialPrayer.bengaliOffsetDays === d;
                  return (
                    <button
                      key={`bn-${d}`}
                      type="button"
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          usePersonalBanglaOffset: true,
                          banglaDateAdjustment: d,
                        }))
                      }
                      className={`rounded-lg py-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F5132] text-white'
                          : 'bg-[#EFECE5] text-[#565D5A] hover:text-[#191C1B]'
                      }`}
                    >
                      {d > 0 ? `+${d}` : d === 0 ? '0' : d}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#565D5A]">
                {prefs.usePersonalBanglaOffset
                  ? 'Using your personal adjustment (replaces official offset — never double-added).'
                  : `Following official madrasa adjustment (${officialPrayer.bengaliOffsetDays >= 0 ? '+' : ''}${officialPrayer.bengaliOffsetDays} day).`}
              </p>
            </div>

            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#0F5132]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  <h3 className="font-display text-lg font-medium text-[#191C1B]">
                    E. Hijri Date Adjustment
                  </h3>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#565D5A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.usePersonalHijriOffset}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        usePersonalHijriOffset: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 accent-[#0F5132]"
                  />
                  Personal override
                </label>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {ADJ_OPTIONS.map((d) => {
                  const active = prefs.usePersonalHijriOffset
                    ? prefs.hijriDateAdjustment === d
                    : officialPrayer.hijriOffsetDays === d;
                  return (
                    <button
                      key={`hj-${d}`}
                      type="button"
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          usePersonalHijriOffset: true,
                          hijriDateAdjustment: d,
                        }))
                      }
                      className={`rounded-lg py-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F5132] text-white'
                          : 'bg-[#EFECE5] text-[#565D5A] hover:text-[#191C1B]'
                      }`}
                    >
                      {d > 0 ? `+${d}` : d === 0 ? '0' : d}
                    </button>
                  );
                })}
              </div>

              <select
                value={prefs.hijriMethod}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    usePersonalHijriOffset: true,
                    hijriMethod: e.target.value as HijriCalendarMethod,
                  }))
                }
                className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 text-xs"
              >
                <option value="local_moon_sighting">Local Moon Sighting (Recommended)</option>
                <option value="islamic_umalqura">Umm al-Qura (Calculated)</option>
                <option value="islamic_civil">Tabular / Civil Hijri</option>
              </select>
              <p className="text-xs text-[#565D5A]">
                {officialPrayer.moonSightingConfirmed
                  ? `Official local moon sighting confirmed${officialPrayer.officialRamadanStartDate ? ` (1st Ramadan: ${officialPrayer.officialRamadanStartDate})` : ''}.`
                  : 'Local moon sighting takes priority when confirmed by the madrasa.'}
              </p>
            </div>
          </div>

          {/* Voice Alerts & Language Preferences */}
          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="personal-language" className="block text-xs font-medium text-[#565D5A]">
                  Preferred Interface &amp; Announcement Language
                </label>
                <select
                  id="personal-language"
                  value={prefs.language}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, language: e.target.value as VoiceLanguage }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
                >
                  {(['bn', 'ar', 'ur', 'en'] as VoiceLanguage[]).map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_META[code].name} ({LANGUAGE_META[code].nativeName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-[#565D5A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                    My Voice Volume
                  </span>
                  <span className="font-mono tabular-nums text-[#191C1B]">
                    {Math.round(prefs.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={prefs.volume}
                  aria-label="Personal voice volume"
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdate((prev) => ({ ...prev, volume: v }));
                    onVolumeChange(v);
                  }}
                  className="mt-3 h-2 w-full accent-[#0F5132] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex items-center justify-between gap-2 rounded-lg bg-[#F8F6F1] px-3.5 py-2.5 text-xs font-medium cursor-pointer">
                <span>Sehri Alerts</span>
                <input
                  type="checkbox"
                  checked={prefs.sehriAlertsEnabled}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, sehriAlertsEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#0F5132]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg bg-[#F8F6F1] px-3.5 py-2.5 text-xs font-medium cursor-pointer">
                <span>Iftar Alerts</span>
                <input
                  type="checkbox"
                  checked={prefs.iftarAlertsEnabled}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, iftarAlertsEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#0F5132]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg bg-[#F8F6F1] px-3.5 py-2.5 text-xs font-medium cursor-pointer">
                <span>Adhan Playback</span>
                <input
                  type="checkbox"
                  checked={prefs.adhanEnabled}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, adhanEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#0F5132]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-[#565D5A]">Sehri Reminder Intervals</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SEHRI_CHOICES.map((mins) => {
                    const active = prefs.sehriIntervals.includes(mins);
                    return (
                      <button
                        key={`s-${mins}`}
                        type="button"
                        onClick={() => onToggleInterval('sehri', mins)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums cursor-pointer ${
                          active
                            ? 'bg-[#0F5132] text-white'
                            : 'bg-[#EFECE5] text-[#565D5A] hover:text-[#191C1B]'
                        }`}
                      >
                        {mins === 0 ? 'Exact End' : `${mins}m`}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[#565D5A]">Iftar Reminder Intervals</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {IFTAR_CHOICES.map((mins) => {
                    const active = prefs.iftarIntervals.includes(mins);
                    return (
                      <button
                        key={`i-${mins}`}
                        type="button"
                        onClick={() => onToggleInterval('iftar', mins)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums cursor-pointer ${
                          active
                            ? 'bg-[#0F5132] text-white'
                            : 'bg-[#EFECE5] text-[#565D5A] hover:text-[#191C1B]'
                        }`}
                      >
                        {mins === 0 ? 'Exact Iftar' : `${mins}m`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Notification Topics */}
        <div className="lg:col-span-4 space-y-5 rounded-xl border border-[#191C1B]/10 bg-white p-6 self-start">
          <div className="flex items-center gap-2 text-[#0F5132]">
            <Bell className="h-5 w-5" aria-hidden="true" />
            <h3 className="font-display text-xl font-medium text-[#191C1B]">
              Notification Topics
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#565D5A]">
            Choose which alerts you want displayed on this device when Web Push notifications are enabled.
          </p>

          <div className="divide-y divide-[#191C1B]/8 border-t border-b border-[#191C1B]/8">
            {CATEGORY_LABELS.map((cat) => (
              <label
                key={cat.id}
                className="flex items-center justify-between gap-3 py-3 text-sm cursor-pointer"
              >
                <span className="text-[#191C1B]">{cat.label}</span>
                <input
                  type="checkbox"
                  checked={prefs.pushCategories[cat.id]}
                  onChange={() => onToggleCategory(cat.id)}
                  className="h-4 w-4 accent-[#0F5132] cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {pushState.subscribed ? (
              <>
                <button
                  type="button"
                  disabled={pushState.busy}
                  onClick={() => void pushState.sendTestPush(prefs.language)}
                  className="rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Send Test Push
                </button>
                <button
                  type="button"
                  disabled={pushState.busy}
                  onClick={() => void pushState.unsubscribe()}
                  className="rounded-lg border border-[#191C1B]/20 px-4 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Disable Push
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={pushState.busy || pushState.permission === 'unsupported'}
                onClick={() => void pushState.subscribe()}
                className="rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
              >
                {pushState.busy ? 'Enabling...' : 'Enable Notifications'}
              </button>
            )}
          </div>
          {pushState.statusMessage && (
            <p className="text-xs font-medium text-[#0F5132]">{pushState.statusMessage}</p>
          )}
        </div>
      </div>
    </section>
  );
};
