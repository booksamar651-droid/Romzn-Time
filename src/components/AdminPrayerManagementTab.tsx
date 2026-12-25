import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Copy,
  Globe,
  MapPin,
  Moon,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { formatDateTime12h, formatTimeDisplay } from '../lib/calendar';
import {
  ALL_IANA_TIMEZONES,
  getAreas,
  getCities,
  getCountries,
  getDistricts,
  getStates,
} from '../lib/locations';
import {
  calculateDailyPrayerSchedule,
  validateDailyPrayerWindows,
} from '../lib/prayerCalc';
import type {
  AsrMadhhab,
  CalcMethod,
  DailyPrayerSchedule,
  HijriCalendarMethod,
  PrayerKey,
  PrayerSettings,
  PublicAppState,
  TimeFormat,
} from '../types';

interface AdminPrayerManagementTabProps {
  state: PublicAppState;
  adminToken: string | null;
  onTokenInvalid: () => void;
  onStateUpdated: (next: PublicAppState) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const PRAYER_ROWS: { key: PrayerKey; label: string; bn: string }[] = [
  { key: 'fajr', label: 'Fajr', bn: 'ফজর' },
  { key: 'dhuhr', label: 'Dhuhr', bn: 'যোহর' },
  { key: 'asr', label: 'Asr', bn: 'আসর' },
  { key: 'maghrib', label: 'Maghrib', bn: 'মাগরিব' },
  { key: 'isha', label: 'Isha', bn: 'এশা' },
];

function parseCsvBulk(text: string): Partial<DailyPrayerSchedule>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length === 0) return [];
  const header = lines[0].toLowerCase();
  const startIdx = header.includes('date') && header.includes('fajr') ? 1 : 0;
  const rows: Partial<DailyPrayerSchedule>[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    // Expected columns: date,sehriEnd,iftarTime,fajrStart,fajrEnd,fajrIqamah,dhuhrStart,dhuhrEnd,dhuhrIqamah,asrStart,asrEnd,asrIqamah,maghribStart,maghribEnd,maghribIqamah,ishaStart,ishaEnd,ishaIqamah,taraweehTime
    if (cols.length < 18) continue;
    rows.push({
      date: cols[0],
      sehriEnd: cols[1],
      iftarTime: cols[2],
      sunrise: cols[4],
      taraweehTime: cols[18] || null,
      prayers: {
        fajr: { start: cols[3], end: cols[4], iqamah: cols[5] || null },
        dhuhr: { start: cols[6], end: cols[7], iqamah: cols[8] || null },
        asr: { start: cols[9], end: cols[10], iqamah: cols[11] || null },
        maghrib: { start: cols[12], end: cols[13], iqamah: cols[14] || null },
        isha: { start: cols[15], end: cols[16], iqamah: cols[17] || null },
      },
    });
  }
  return rows;
}

export const AdminPrayerManagementTab: React.FC<AdminPrayerManagementTabProps> = ({
  state,
  adminToken,
  onTokenInvalid,
  onStateUpdated,
  onToast,
}) => {
  const [busy, setBusy] = useState(false);
  const [draftSettings, setDraftSettings] = useState<PrayerSettings>(() =>
    structuredClone(state.prayerSettings)
  );
  const [selectedDate, setSelectedDate] = useState<string>(state.todayDate);

  const buildDraftForDate = (dateStr: string): DailyPrayerSchedule => {
    const approved = state.dailyPrayerSchedules[dateStr];
    if (approved) return structuredClone(approved);
    const calc = calculateDailyPrayerSchedule(dateStr, {
      latitude: state.prayerSettings.latitude,
      longitude: state.prayerSettings.longitude,
      timezone: state.settings.timezone,
      asrMadhhab: state.prayerSettings.asrMadhhab,
      method: state.prayerSettings.method,
      taraweehDefault: state.prayerSettings.defaultTaraweehTime,
    });
    const timetableRow = state.timetable.find((r) => r.date === dateStr);
    return {
      date: dateStr,
      sehriEnd: timetableRow?.sehriEnd ?? calc.sehriEnd,
      iftarTime: timetableRow?.iftarTime ?? calc.iftarTime,
      sunrise: calc.sunrise,
      taraweehTime: calc.taraweehTime,
      prayers: calc.prayers,
      source: 'estimated',
    };
  };

  const [draftDaily, setDraftDaily] = useState<DailyPrayerSchedule>(() =>
    buildDraftForDate(state.todayDate)
  );

  // Copy range state
  const [copyFrom, setCopyFrom] = useState<string>(state.todayDate);
  const [copyTo, setCopyTo] = useState<string>(state.todayDate);

  // Bulk upload state
  const [bulkText, setBulkText] = useState('');
  const [bulkPreview, setBulkPreview] = useState<{
    rows: Partial<DailyPrayerSchedule>[];
    error: string | null;
  } | null>(null);
  const bulkFileRef = useRef<HTMLInputElement | null>(null);
  const [broadcastMoonNotice, setBroadcastMoonNotice] = useState(true);

  const countries = useMemo(() => getCountries(), []);
  const states = useMemo(
    () => getStates(draftSettings.country || 'India'),
    [draftSettings.country]
  );
  const districts = useMemo(
    () => getDistricts(draftSettings.country || 'India', draftSettings.state || ''),
    [draftSettings.country, draftSettings.state]
  );
  const cities = useMemo(
    () =>
      getCities(
        draftSettings.country || 'India',
        draftSettings.state || '',
        draftSettings.district || ''
      ),
    [draftSettings.country, draftSettings.state, draftSettings.district]
  );
  const areas = useMemo(
    () =>
      getAreas(
        draftSettings.country || 'India',
        draftSettings.state || '',
        draftSettings.district || '',
        draftSettings.city || ''
      ),
    [draftSettings.country, draftSettings.state, draftSettings.district, draftSettings.city]
  );

  const handleConfirmMoonSighting = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/moon-sighting/confirm', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          officialRamadanStartDate: draftSettings.officialRamadanStartDate || undefined,
          hijriOffsetDays: draftSettings.hijriOffsetDays,
          approvedBy: draftSettings.moonSightingApprovedBy || 'Madrasa Hilal Committee',
          note: draftSettings.moonSightingNote || '',
          broadcastNotice: broadcastMoonNotice,
        }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not confirm moon sighting.');
        return;
      }
      onStateUpdated(data);
      onToast(
        'ok',
        broadcastMoonNotice
          ? 'Local moon sighting confirmed, published, and sent to notices.'
          : 'Local moon sighting confirmed and published.'
      );
    } catch {
      onToast('err', 'Network error while confirming moon sighting.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setDraftSettings(structuredClone(state.prayerSettings));
  }, [state.prayerSettings]);

  useEffect(() => {
    setDraftDaily(buildDraftForDate(selectedDate));
  }, [selectedDate, state.dailyPrayerSchedules, state.prayerSettings, state.settings.timezone]);

  const validation = useMemo(
    () => validateDailyPrayerWindows(draftDaily.prayers),
    [draftDaily.prayers]
  );

  const authHeaders = (): HeadersInit => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminToken ?? ''}`,
  });

  const savePrayerSettings = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/prayer-settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(draftSettings),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not save prayer settings.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', 'Prayer calculation, date corrections, and countdown visibility saved.');
    } catch {
      onToast('err', 'Network error while saving prayer settings.');
    } finally {
      setBusy(false);
    }
  };

  const saveDailySchedule = async () => {
    if (!validation.valid) {
      onToast('err', validation.errors[0]);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/prayer-schedule/${encodeURIComponent(selectedDate)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(draftDaily),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not save daily prayer schedule.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', `Approved prayer schedule saved for ${selectedDate}.`);
    } catch {
      onToast('err', 'Network error while saving daily schedule.');
    } finally {
      setBusy(false);
    }
  };

  const revertDailyToEstimated = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/prayer-schedule/${encodeURIComponent(selectedDate)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not revert date.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', `${selectedDate} reverted to estimated astronomical times.`);
    } catch {
      onToast('err', 'Network error while reverting date.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRange = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/prayer-schedule/copy', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          sourceDate: selectedDate,
          fromDate: copyFrom,
          toDate: copyTo,
        }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as {
        copied?: number;
        state?: PublicAppState;
        error?: string;
      };
      if (!res.ok || !data.state) {
        onToast('err', data.error || 'Could not copy schedule.');
        return;
      }
      onStateUpdated(data.state);
      onToast('ok', `Copied ${selectedDate} schedule to ${data.copied} date(s).`);
    } catch {
      onToast('err', 'Network error while copying schedule.');
    } finally {
      setBusy(false);
    }
  };

  const parseBulkInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setBulkPreview(null);
      return;
    }
    try {
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        const rows = Array.isArray(parsed) ? parsed : [parsed];
        setBulkPreview({ rows, error: null });
      } else {
        const rows = parseCsvBulk(trimmed);
        if (rows.length === 0) {
          setBulkPreview({
            rows: [],
            error: 'No valid CSV rows found. Expected 18+ comma-separated columns per row.',
          });
        } else {
          setBulkPreview({ rows, error: null });
        }
      }
    } catch (err) {
      setBulkPreview({ rows: [], error: (err as Error).message || 'Invalid JSON/CSV format.' });
    }
  };

  const handleBulkUpload = async () => {
    if (!bulkPreview || bulkPreview.rows.length === 0 || bulkPreview.error) {
      onToast('err', 'Preview valid JSON or CSV rows first.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/prayer-schedule/bulk', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ rows: bulkPreview.rows }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as {
        imported?: number;
        state?: PublicAppState;
        error?: string;
      };
      if (!res.ok || !data.state) {
        onToast('err', data.error || 'Bulk import failed validation.');
        return;
      }
      onStateUpdated(data.state);
      setBulkText('');
      setBulkPreview(null);
      onToast('ok', `Imported ${data.imported} approved daily prayer schedule(s).`);
    } catch {
      onToast('err', 'Network error during bulk import.');
    } finally {
      setBusy(false);
    }
  };

  const isDateApproved = Boolean(state.dailyPrayerSchedules[selectedDate]);

  return (
    <div className="space-y-8">
      {/* Section 1: Calculation Settings, Date Offsets & Countdown Visibility */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#191C1B]/8 pb-4">
          <div>
            <h2 className="font-display text-xl font-medium text-[#191C1B]">
              Calculation, Triple-Date Correction &amp; Countdowns
            </h2>
            <p className="text-xs text-[#565D5A]">
              Hanafi Asr is enabled by default. Adjustments sync immediately across public portal and installed PWA.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void savePrayerSettings()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Calculation Settings
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-2 text-xs font-semibold text-[#0F5132]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Official Madrasa Location &amp; Timezone
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Country</label>
            <select
              value={draftSettings.country}
              onChange={(e) => {
                const country = e.target.value;
                const nextState = getStates(country)[0] ?? '';
                const nextDistrict = getDistricts(country, nextState)[0] ?? '';
                const nextCity = getCities(country, nextState, nextDistrict)[0] ?? '';
                const nextEntry = getAreas(country, nextState, nextDistrict, nextCity)[0];
                setDraftSettings({
                  ...draftSettings,
                  country,
                  state: nextState,
                  district: nextDistrict,
                  city: nextCity,
                  area: nextEntry?.area ?? '',
                  latitude: nextEntry?.latitude ?? draftSettings.latitude,
                  longitude: nextEntry?.longitude ?? draftSettings.longitude,
                  timezone: nextEntry?.timezone ?? draftSettings.timezone,
                  locationLabel: nextEntry ? `${nextEntry.city} (${nextEntry.area})` : draftSettings.locationLabel,
                });
              }}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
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
              value={draftSettings.state}
              onChange={(e) => {
                const st = e.target.value;
                const nextDistrict = getDistricts(draftSettings.country, st)[0] ?? '';
                const nextCity = getCities(draftSettings.country, st, nextDistrict)[0] ?? '';
                const nextEntry = getAreas(draftSettings.country, st, nextDistrict, nextCity)[0];
                setDraftSettings({
                  ...draftSettings,
                  state: st,
                  district: nextDistrict,
                  city: nextCity,
                  area: nextEntry?.area ?? '',
                  latitude: nextEntry?.latitude ?? draftSettings.latitude,
                  longitude: nextEntry?.longitude ?? draftSettings.longitude,
                  timezone: nextEntry?.timezone ?? draftSettings.timezone,
                  locationLabel: nextEntry ? `${nextEntry.city} (${nextEntry.area})` : draftSettings.locationLabel,
                });
              }}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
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
              value={draftSettings.district}
              onChange={(e) => {
                const dist = e.target.value;
                const nextCity = getCities(draftSettings.country, draftSettings.state, dist)[0] ?? '';
                const nextEntry = getAreas(draftSettings.country, draftSettings.state, dist, nextCity)[0];
                setDraftSettings({
                  ...draftSettings,
                  district: dist,
                  city: nextCity,
                  area: nextEntry?.area ?? '',
                  latitude: nextEntry?.latitude ?? draftSettings.latitude,
                  longitude: nextEntry?.longitude ?? draftSettings.longitude,
                  timezone: nextEntry?.timezone ?? draftSettings.timezone,
                  locationLabel: nextEntry ? `${nextEntry.city} (${nextEntry.area})` : draftSettings.locationLabel,
                });
              }}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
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
              value={draftSettings.city}
              onChange={(e) => {
                const city = e.target.value;
                const nextEntry = getAreas(draftSettings.country, draftSettings.state, draftSettings.district, city)[0];
                setDraftSettings({
                  ...draftSettings,
                  city,
                  area: nextEntry?.area ?? '',
                  latitude: nextEntry?.latitude ?? draftSettings.latitude,
                  longitude: nextEntry?.longitude ?? draftSettings.longitude,
                  timezone: nextEntry?.timezone ?? draftSettings.timezone,
                  locationLabel: nextEntry ? `${nextEntry.city} (${nextEntry.area})` : draftSettings.locationLabel,
                });
              }}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Village / Area</label>
            {areas.length > 0 ? (
              <select
                value={areas.some((a) => a.area === draftSettings.area) ? draftSettings.area : '__custom__'}
                onChange={(e) => {
                  if (e.target.value === '__custom__') return;
                  const match = areas.find((a) => a.area === e.target.value);
                  if (match) {
                    setDraftSettings({
                      ...draftSettings,
                      area: match.area,
                      latitude: match.latitude,
                      longitude: match.longitude,
                      timezone: match.timezone,
                      locationLabel: `${match.city} (${match.area})`,
                    });
                  }
                }}
                className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.area}>
                    {a.area}
                  </option>
                ))}
                {!areas.some((a) => a.area === draftSettings.area) && (
                  <option value="__custom__">{draftSettings.area || 'Custom Area'}</option>
                )}
              </select>
            ) : (
              <input
                type="text"
                value={draftSettings.area}
                onChange={(e) => setDraftSettings({ ...draftSettings, area: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={draftSettings.latitude}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, latitude: Number(e.target.value) })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={draftSettings.longitude}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, longitude: Number(e.target.value) })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3 w-3 text-[#0F5132]" aria-hidden="true" />
                Official IANA Timezone
              </span>
            </label>
            <select
              value={draftSettings.timezone}
              onChange={(e) => setDraftSettings({ ...draftSettings, timezone: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              {ALL_IANA_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
              {!ALL_IANA_TIMEZONES.some((tz) => tz.value === draftSettings.timezone) && (
                <option value={draftSettings.timezone}>{draftSettings.timezone}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Default Time Format</label>
            <select
              value={draftSettings.defaultTimeFormat}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  defaultTimeFormat: e.target.value as TimeFormat,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              <option value="12h">12-Hour (04:30 AM / 01:30 PM)</option>
              <option value="24h">24-Hour (04:30 / 13:30)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Asr Madhhab</label>
            <select
              value={draftSettings.asrMadhhab}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, asrMadhhab: e.target.value as AsrMadhhab })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              <option value="hanafi">Hanafi (Default · Shadow 2x)</option>
              <option value="standard">Standard / Shafi&apos;i (Shadow 1x)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Calculation Method</label>
            <select
              value={draftSettings.method}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, method: e.target.value as CalcMethod })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              <option value="karachi">Karachi (18° / 18°)</option>
              <option value="mwl">Muslim World League (18° / 17°)</option>
              <option value="isna">ISNA (15° / 15°)</option>
              <option value="umm_al_qura">Umm al-Qura (18.5° / 90m)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">
              Default Taraweeh Time (optional)
            </label>
            <input
              type="time"
              value={draftSettings.defaultTaraweehTime ?? ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  defaultTaraweehTime: e.target.value || null,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
            {draftSettings.defaultTaraweehTime && (
              <p className="mt-1 font-mono text-xs font-semibold text-[#0F5132] tabular-nums">
                {formatTimeDisplay(draftSettings.defaultTaraweehTime, '12h')}
              </p>
            )}
          </div>
        </div>

        {/* Official Bengali & Hijri Date Adjustments (-2 to +2 days) */}
        <div className="grid grid-cols-1 gap-5 border-t border-[#191C1B]/8 pt-5 md:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#191C1B]">
              Official Bengali Date Adjustment (days)
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {([-2, -1, 0, 1, 2] as const).map((delta) => {
                const active = draftSettings.bengaliOffsetDays === delta;
                return (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      setDraftSettings({ ...draftSettings, bengaliOffsetDays: delta })
                    }
                    className={`rounded-lg border px-2 py-2 text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#0F5132] bg-[#0F5132] text-white'
                        : 'border-[#191C1B]/15 bg-[#F8F6F1] text-[#191C1B] hover:border-[#0F5132]/40'
                    }`}
                  >
                    {delta === 0 ? '0 (Def)' : delta > 0 ? `+${delta}` : String(delta)}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#565D5A]">
              Applies across the public portal for visitors who have not set a personal Bengali offset.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#191C1B]">
              Official Hijri / Arabic Date Adjustment (days)
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {([-2, -1, 0, 1, 2] as const).map((delta) => {
                const active = draftSettings.hijriOffsetDays === delta;
                return (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      setDraftSettings({ ...draftSettings, hijriOffsetDays: delta })
                    }
                    className={`rounded-lg border px-2 py-2 text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#0F5132] bg-[#0F5132] text-white'
                        : 'border-[#191C1B]/15 bg-[#F8F6F1] text-[#191C1B] hover:border-[#0F5132]/40'
                    }`}
                  >
                    {delta === 0 ? '0 (Def)' : delta > 0 ? `+${delta}` : String(delta)}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#565D5A]">
              Clamped strictly to ±2 days. Base calendar dates are never overwritten.
            </p>
          </div>
        </div>

        <div className="border-t border-[#191C1B]/8 pt-4">
          <p className="text-xs font-semibold text-[#191C1B] mb-3">Public Countdown &amp; Calendar Visibility</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-sm">
            {(
              [
                ['showTripleDate', 'Triple Date Display'],
                ['showPrayerCountdowns', 'Live Prayer Countdown'],
                ['showSehriCountdown', 'Sehri Countdown'],
                ['showIftarCountdown', 'Iftar Countdown'],
                ['showTaraweehCountdown', 'Taraweeh Countdown'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.countdowns[key]}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      countdowns: {
                        ...draftSettings.countdowns,
                        [key]: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-[#0F5132] cursor-pointer"
                />
                <span className="text-xs font-medium text-[#191C1B]">{label}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Section 1B: Local Moon Sighting & Official Hijri Confirmation */}
      <section className="rounded-xl border border-[#9A6B25]/25 bg-white p-6 sm:p-8 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#191C1B]/8 pb-4">
          <div className="flex items-start gap-2.5">
            <Moon className="mt-0.5 h-5 w-5 text-[#9A6B25] shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-medium text-[#191C1B]">
                Local Moon Sighting &amp; Official Hijri Confirmation
              </h2>
              <p className="text-xs text-[#565D5A]">
                When confirmed, the official local moon sighting date takes priority over Umm al-Qura and Civil calculations.
              </p>
            </div>
          </div>
          {state.prayerSettings.moonSightingConfirmed ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] whitespace-nowrap shrink-0">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirmed
            </span>
          ) : (
            <span className="text-xs font-medium text-[#9A6B25] whitespace-nowrap shrink-0">
              Awaiting Confirmation
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Hijri Calendar Method</label>
            <select
              value={draftSettings.hijriMethod}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  hijriMethod: e.target.value as HijriCalendarMethod,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            >
              <option value="local_moon_sighting">Local Moon Sighting (Priority)</option>
              <option value="islamic_umalqura">Umm al-Qura (Saudi)</option>
              <option value="islamic_civil">Islamic Civil (Tabular)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">
              Official 1st Ramadan Date
            </label>
            <input
              type="date"
              value={draftSettings.officialRamadanStartDate ?? ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  officialRamadanStartDate: e.target.value || null,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Approved By</label>
            <input
              type="text"
              value={draftSettings.moonSightingApprovedBy ?? ''}
              placeholder="Madrasa Hilal Committee"
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  moonSightingApprovedBy: e.target.value,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">
              Committee Note (optional)
            </label>
            <input
              type="text"
              value={draftSettings.moonSightingNote ?? ''}
              placeholder="Crescent sighted locally"
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  moonSightingNote: e.target.value,
                })
              }
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#191C1B]/8 pt-4">
          <div className="space-y-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={broadcastMoonNotice}
                onChange={(e) => setBroadcastMoonNotice(e.target.checked)}
                className="h-4 w-4 accent-[#0F5132] cursor-pointer"
              />
              <span className="text-xs font-medium text-[#191C1B]">
                Also publish pinned official notice &amp; send Web Push alert
              </span>
            </label>
            {state.prayerSettings.moonSightingConfirmedAt && (
              <p className="text-[11px] text-[#565D5A]">
                Last confirmed:{' '}
                <span className="font-mono tabular-nums">
                  {formatDateTime12h(
                    state.prayerSettings.moonSightingConfirmedAt,
                    draftSettings.timezone || state.prayerSettings.timezone
                  )}
                </span>{' '}
                by {state.prayerSettings.moonSightingApprovedBy || 'Madrasa Hilal Committee'}.
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirmMoonSighting()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#9A6B25] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#7d561d] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm &amp; Publish Moon Sighting
          </button>
        </div>
      </section>

      {/* Section 2: Daily Start / End / Iqamah Schedule Editor */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#191C1B]/8 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="block text-xs font-medium text-[#565D5A]">Edit Schedule for Date</label>
              <div className="mt-1 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="pt-4">
              <span
                className={`text-xs font-semibold ${
                  isDateApproved ? 'text-[#0F5132]' : 'text-[#9A6B25]'
                }`}
              >
                {isDateApproved ? 'Approved Override Active' : 'Estimated (Astronomical)'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDateApproved && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void revertDailyToEstimated()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Revert to Estimated
              </button>
            )}
            <button
              type="button"
              disabled={busy || !validation.valid}
              onClick={() => void saveDailySchedule()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Approved Day
            </button>
          </div>
        </div>

        {!validation.valid && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#9A3412]/30 bg-[#9A3412]/8 p-3 text-xs text-[#9A3412]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <ul className="space-y-0.5">
              {validation.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Ramadan Core Times & Individual Date Text Overrides */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Sehri Ending</label>
            <input
              type="time"
              value={draftDaily.sehriEnd}
              onChange={(e) => setDraftDaily({ ...draftDaily, sehriEnd: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-sm tabular-nums"
            />
            <p className="mt-1 font-mono text-xs font-semibold text-[#191C1B] tabular-nums">
              {formatTimeDisplay(draftDaily.sehriEnd, '12h')}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Iftar Time</label>
            <input
              type="time"
              value={draftDaily.iftarTime}
              onChange={(e) => setDraftDaily({ ...draftDaily, iftarTime: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-sm tabular-nums"
            />
            <p className="mt-1 font-mono text-xs font-semibold text-[#0F5132] tabular-nums">
              {formatTimeDisplay(draftDaily.iftarTime, '12h')}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Taraweeh (optional)</label>
            <input
              type="time"
              value={draftDaily.taraweehTime ?? ''}
              onChange={(e) =>
                setDraftDaily({ ...draftDaily, taraweehTime: e.target.value || null })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-sm tabular-nums"
            />
            {draftDaily.taraweehTime && (
              <p className="mt-1 font-mono text-xs font-semibold text-[#9A6B25] tabular-nums">
                {formatTimeDisplay(draftDaily.taraweehTime, '12h')}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Hijri Override Text</label>
            <input
              type="text"
              value={draftDaily.hijriOverride ?? ''}
              placeholder="Optional exact date"
              onChange={(e) =>
                setDraftDaily({ ...draftDaily, hijriOverride: e.target.value || undefined })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Bengali Override Text</label>
            <input
              type="text"
              value={draftDaily.bengaliOverride ?? ''}
              placeholder="Optional exact date"
              onChange={(e) =>
                setDraftDaily({ ...draftDaily, bengaliOverride: e.target.value || undefined })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        {/* Prayer Start / End / Separate Iqamah Table */}
        <div className="overflow-x-auto rounded-lg border border-[#191C1B]/10">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#191C1B]/10 bg-[#F8F6F1] text-xs font-medium text-[#565D5A]">
                <th className="px-4 py-3">Prayer</th>
                <th className="px-4 py-3">Start Time</th>
                <th className="px-4 py-3">End Time</th>
                <th className="px-4 py-3">Iqamah Time (Separate)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#191C1B]/8">
              {PRAYER_ROWS.map((row) => {
                const win = draftDaily.prayers[row.key];
                return (
                  <tr key={row.key}>
                    <td className="px-4 py-3 font-medium text-[#191C1B]">
                      {row.label} <span className="text-xs font-normal text-[#565D5A]">· {row.bn}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={win.start}
                          onChange={(e) =>
                            setDraftDaily({
                              ...draftDaily,
                              prayers: {
                                ...draftDaily.prayers,
                                [row.key]: { ...win, start: e.target.value },
                              },
                            })
                          }
                          className="rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                        <span className="font-mono text-xs font-semibold text-[#191C1B] tabular-nums whitespace-nowrap">
                          {formatTimeDisplay(win.start, '12h')}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={win.end}
                          onChange={(e) =>
                            setDraftDaily({
                              ...draftDaily,
                              prayers: {
                                ...draftDaily.prayers,
                                [row.key]: { ...win, end: e.target.value },
                              },
                            })
                          }
                          className="rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                        <span className="font-mono text-xs text-[#565D5A] tabular-nums whitespace-nowrap">
                          {formatTimeDisplay(win.end, '12h')}
                        </span>
                        {row.key === 'isha' && (
                          <span className="text-[11px] text-[#565D5A] whitespace-nowrap">(next day)</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={win.iqamah ?? ''}
                          onChange={(e) =>
                            setDraftDaily({
                              ...draftDaily,
                              prayers: {
                                ...draftDaily.prayers,
                                [row.key]: { ...win, iqamah: e.target.value || null },
                              },
                            })
                          }
                          className="rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                        {win.iqamah && (
                          <span className="font-mono text-xs font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                            {formatTimeDisplay(win.iqamah, '12h')}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Copy to Date Range & Bulk Upload JSON/CSV */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#0F5132]">
            <Copy className="h-4 w-4" aria-hidden="true" />
            <h3 className="font-display text-lg font-medium text-[#191C1B]">
              Copy Schedule to Multiple Dates
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#565D5A]">
            Duplicate the currently selected date&apos;s prayer windows, Iqamah, Sehri, Iftar, and Taraweeh times across up to 31 consecutive days.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#565D5A]">From Date</label>
              <input
                type="date"
                value={copyFrom}
                onChange={(e) => setCopyFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#565D5A]">To Date</label>
              <input
                type="date"
                value={copyTo}
                onChange={(e) => setCopyTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-1.5 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCopyRange()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy {selectedDate} to Range
          </button>
        </section>

        <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0F5132]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <h3 className="font-display text-lg font-medium text-[#191C1B]">
                Bulk Upload (JSON / CSV)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => bulkFileRef.current?.click()}
              className="rounded-lg border border-[#191C1B]/15 px-3 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
            >
              Choose File
            </button>
            <input
              ref={bulkFileRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                void file.text().then((txt) => {
                  setBulkText(txt);
                  parseBulkInput(txt);
                });
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-[#565D5A]">
            Paste JSON array of schedules or CSV rows (date, sehriEnd, iftarTime, fajrS/E/Iq, dhuhrS/E/Iq, asrS/E/Iq, maghribS/E/Iq, ishaS/E/Iq, taraweeh). All rows are validated before saving.
          </p>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => {
              setBulkText(e.target.value);
              parseBulkInput(e.target.value);
            }}
            placeholder='[{"date":"2026-03-01","sehriEnd":"04:50","iftarTime":"17:58","prayers":{...}}]'
            className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-xs"
          />
          {bulkPreview && (
            <p
              className={`text-xs ${
                bulkPreview.error ? 'text-[#9A3412]' : 'text-[#0F5132] font-medium'
              }`}
            >
              {bulkPreview.error
                ? bulkPreview.error
                : `Ready to import ${bulkPreview.rows.length} day(s).`}
            </p>
          )}
          <button
            type="button"
            disabled={busy || !bulkPreview || Boolean(bulkPreview.error) || bulkPreview.rows.length === 0}
            onClick={() => void handleBulkUpload()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Validate &amp; Import
          </button>
        </section>
      </div>
    </div>
  );
};
