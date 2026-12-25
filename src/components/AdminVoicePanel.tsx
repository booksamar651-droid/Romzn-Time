import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  History,
  KeyRound,
  LogOut,
  Menu,
  Music,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  LANGUAGE_META,
  TIMEZONE_OPTIONS,
  type AlertEventType,
  type DateOverride,
  type GeminiVoiceName,
  type PublicAppState,
  type ReminderRule,
  type TimetableEntry,
  type VoiceLanguage,
  type VoiceSettings,
} from '../types';
import { formatDateTime12h, formatTimeDisplay } from '../lib/calendar';
import { AdminPortalInfoTab } from './AdminPortalInfoTab';
import { AdminPrayerManagementTab } from './AdminPrayerManagementTab';
import { AdminPwaSettingsTab } from './AdminPwaSettingsTab';
import { AdminSecurityTab } from './AdminSecurityTab';

interface AdminVoicePanelProps {
  state: PublicAppState;
  adminToken: string;
  adminUsername?: string | null;
  initialTab?: AdminTab;
  onTabRouteChange?: (tab: AdminTab) => void;
  onTokenChange: (token: string | null) => void;
  onPasswordChangedRelogin: (message: string) => void;
  onStateUpdated: (next: PublicAppState) => void;
  onLocalPreview: (params: {
    title: string;
    text: string;
    lang: VoiceLanguage;
    audioUrl?: string | null;
    playAdhanAfter?: boolean;
    adhanUrl?: string | null;
  }) => void;
  onVolumeChange: (val: number) => void;
}

export type AdminTab =
  | 'engine'
  | 'prayers'
  | 'rules'
  | 'timetable'
  | 'pwa'
  | 'portal'
  | 'security'
  | 'change-password'
  | 'history';

const GEMINI_VOICES: { value: GeminiVoiceName; label: string }[] = [
  { value: 'Charon', label: 'Charon (Warm & resonant)' },
  { value: 'Kore', label: 'Kore (Clear & composed)' },
  { value: 'Fenrir', label: 'Fenrir (Deep & steady)' },
  { value: 'Puck', label: 'Puck (Bright & crisp)' },
  { value: 'Zephyr', label: 'Zephyr (Soft & calm)' },
];

export const AdminVoicePanel: React.FC<AdminVoicePanelProps> = ({
  state,
  adminToken,
  adminUsername,
  initialTab = 'engine',
  onTabRouteChange,
  onTokenChange,
  onPasswordChangedRelogin,
  onStateUpdated,
  onLocalPreview,
  onVolumeChange,
}) => {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  useEffect(() => {
    setTab(initialTab);
    if (initialTab === 'security' || initialTab === 'change-password') {
      setSettingsMenuOpen(true);
    }
  }, [initialTab]);
  const [draftSettings, setDraftSettings] = useState<VoiceSettings>(() => structuredClone(state.settings));
  const [draftTimetable, setDraftTimetable] = useState<TimetableEntry[]>(() =>
    structuredClone(state.timetable)
  );
  const [editLang, setEditLang] = useState<VoiceLanguage>(state.settings.defaultLanguage);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add new custom reminder rule form
  const [newRuleEvent, setNewRuleEvent] = useState<AlertEventType>('sehri');
  const [newRuleMinutes, setNewRuleMinutes] = useState<number>(15);
  const [newRuleLabel, setNewRuleLabel] = useState('');

  // Date override editor state
  const [overrideDate, setOverrideDate] = useState<string>(state.todayDate);
  const [overrideEnabled, setOverrideEnabled] = useState<boolean>(true);
  const [overrideLang, setOverrideLang] = useState<VoiceLanguage | ''>('');
  const [overrideSehri, setOverrideSehri] = useState<'default' | 'on' | 'off'>('default');
  const [overrideIftar, setOverrideIftar] = useState<'default' | 'on' | 'off'>('default');
  const [overrideAdhan, setOverrideAdhan] = useState<'default' | 'on' | 'off'>('default');
  const [overrideNote, setOverrideNote] = useState('');

  const adhanFileRef = useRef<HTMLInputElement | null>(null);
  const ruleUploadRef = useRef<{ ruleId: string; lang: VoiceLanguage } | null>(null);
  const hiddenRuleFileInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftSettings(structuredClone(state.settings));
    setDraftTimetable(structuredClone(state.timetable));
  }, [state.settings, state.timetable]);

  useEffect(() => {
    const existing: DateOverride | undefined = state.settings.dateOverrides[overrideDate];
    if (existing) {
      setOverrideEnabled(existing.enabled !== false);
      setOverrideLang(existing.language ?? '');
      setOverrideSehri(
        existing.sehriEnabled === undefined ? 'default' : existing.sehriEnabled ? 'on' : 'off'
      );
      setOverrideIftar(
        existing.iftarEnabled === undefined ? 'default' : existing.iftarEnabled ? 'on' : 'off'
      );
      setOverrideAdhan(
        existing.autoAdhanEnabled === undefined ? 'default' : existing.autoAdhanEnabled ? 'on' : 'off'
      );
      setOverrideNote(existing.note ?? '');
    } else {
      setOverrideEnabled(true);
      setOverrideLang('');
      setOverrideSehri('default');
      setOverrideIftar('default');
      setOverrideAdhan('default');
      setOverrideNote('');
    }
  }, [overrideDate, state.settings.dateOverrides]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const authHeaders = (): HeadersInit => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminToken}`,
  });

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken ?? ''}` },
      });
    } finally {
      onTokenChange(null);
    }
  };

  const saveSettings = async (overrideSettings?: VoiceSettings) => {
    const payload = overrideSettings ?? draftSettings;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      if (!res.ok) {
        showToast('err', data.error || 'Failed to save settings.');
        return;
      }
      onStateUpdated(data);
      onVolumeChange(data.settings.volume);
      showToast('ok', 'Voice control settings saved and scheduler updated.');
    } catch {
      showToast('err', 'Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  const saveTimetable = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/timetable', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ entries: draftTimetable }),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      if (!res.ok) {
        showToast('err', data.error || 'Invalid timetable data.');
        return;
      }
      onStateUpdated(data);
      showToast('ok', 'Ramadan timetable saved and alerts recalculated.');
    } catch {
      showToast('err', 'Network error while saving timetable.');
    } finally {
      setSaving(false);
    }
  };

  const saveDateOverride = async () => {
    setSaving(true);
    try {
      const body: Partial<DateOverride> = {
        date: overrideDate,
        enabled: overrideEnabled,
        language: overrideLang || undefined,
        sehriEnabled: overrideSehri === 'default' ? undefined : overrideSehri === 'on',
        iftarEnabled: overrideIftar === 'default' ? undefined : overrideIftar === 'on',
        autoAdhanEnabled: overrideAdhan === 'default' ? undefined : overrideAdhan === 'on',
        note: overrideNote.trim() || undefined,
      };
      const res = await fetch(`/api/admin/overrides/${encodeURIComponent(overrideDate)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'Could not save date override.');
        return;
      }
      onStateUpdated(data);
      showToast('ok', `Custom voice schedule saved for ${overrideDate}.`);
    } catch {
      showToast('err', 'Network error saving date override.');
    } finally {
      setSaving(false);
    }
  };

  const deleteDateOverride = async (dateStr: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/overrides/${encodeURIComponent(dateStr)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'Could not remove override.');
        return;
      }
      onStateUpdated(data);
      showToast('ok', `Removed custom schedule for ${dateStr}.`);
    } catch {
      showToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const uploadAudioFile = async (
    file: File,
    purpose: 'adhan' | 'announcement',
    ruleId?: string,
    lang?: VoiceLanguage
  ) => {
    const form = new FormData();
    form.append('audio', file);
    form.append('purpose', purpose);
    if (ruleId) form.append('ruleId', ruleId);
    if (lang) form.append('lang', lang);

    setSaving(true);
    try {
      const res = await fetch('/api/admin/audio/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken ?? ''}` },
        body: form,
      });
      const data = (await res.json()) as {
        state?: PublicAppState;
        uploaded?: { originalName: string };
        error?: string;
      };
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      if (!res.ok || !data.state) {
        showToast('err', data.error || 'Audio upload failed.');
        return;
      }
      onStateUpdated(data.state);
      showToast('ok', `Uploaded ${data.uploaded?.originalName || 'audio file'}.`);
    } catch {
      showToast('err', 'Network error while uploading audio.');
    } finally {
      setSaving(false);
    }
  };

  const deleteAudioFile = async (filename: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/audio/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'Failed to delete file.');
        return;
      }
      onStateUpdated(data);
      showToast('ok', 'Audio file removed.');
    } catch {
      showToast('err', 'Network error deleting file.');
    } finally {
      setSaving(false);
    }
  };

  const triggerBroadcastTest = async (rule: ReminderRule, lang: VoiceLanguage) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/test-broadcast', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ruleId: rule.id,
          lang,
          customText: rule.messages[lang],
          playAdhan: rule.playAdhanAfter,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'Test broadcast failed.');
        return;
      }
      showToast('ok', `Live test dispatched to connected listeners & ${state.pushSubscriberCount} push subscribers.`);
    } catch {
      showToast('err', 'Network error sending test broadcast.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetTodayLocks = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/reset-today-locks', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'Could not reset locks.');
        return;
      }
      onStateUpdated(data);
      showToast('ok', 'Cleared today’s duplicate-prevention locks.');
    } catch {
      showToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const addCustomRule = () => {
    const mins = Math.max(0, Math.min(180, Math.round(Number(newRuleMinutes) || 0)));
    const id = `${newRuleEvent}-${mins}-${Date.now().toString(36)}`;
    const defaultLabel =
      newRuleLabel.trim() ||
      (mins === 0
        ? `Exact ${newRuleEvent === 'sehri' ? 'Sehri ending' : 'Iftar'} time`
        : `${mins} min before ${newRuleEvent === 'sehri' ? 'Sehri ends' : 'Iftar'}`);

    const rule: ReminderRule = {
      id,
      eventType: newRuleEvent,
      minutesBefore: mins,
      enabled: true,
      label: defaultLabel,
      messages: {
        bn:
          newRuleEvent === 'sehri'
            ? `সম্মানিত মুসল্লিগণ, সেহেরির সময় শেষ হতে আর ${mins} মিনিট বাকি রয়েছে।`
            : `আলহামদুলিল্লাহ! ইফতারের সময় হতে আর ${mins} মিনিট বাকি রয়েছে।`,
        ar:
          newRuleEvent === 'sehri'
            ? `أيها المسلمون الكرام، بقي ${mins} دقيقة على انتهاء وقت السحور.`
            : `الحمد لله، بقي ${mins} دقيقة على وقت الإفطار.`,
        ur:
          newRuleEvent === 'sehri'
            ? `معزز حضرات، سحری کا وقت ختم ہونے میں ${mins} منٹ باقی ہیں۔`
            : `الحمد للہ! افطار کے وقت میں ${mins} منٹ باقی ہیں۔`,
        en:
          newRuleEvent === 'sehri'
            ? `Respected brothers and sisters, ${mins} minutes remain until Sehri ends.`
            : `Alhamdulillah! ${mins} minutes remain until Iftar time.`,
      },
      audioFiles: {},
      playAdhanAfter: newRuleEvent === 'iftar' && mins === 0,
    };

    const nextRules = [...draftSettings.rules, rule].sort((a, b) => {
      if (a.eventType !== b.eventType) return a.eventType === 'sehri' ? -1 : 1;
      return b.minutesBefore - a.minutesBefore;
    });

    setDraftSettings({ ...draftSettings, rules: nextRules });
    setNewRuleLabel('');
    showToast('ok', 'Added rule draft. Click Save Settings to apply.');
  };

  return (
    <div className="space-y-8 pb-24">
      <input
        ref={hiddenRuleFileInput}
        type="file"
        accept="audio/mpeg,audio/mp3,audio/wav,audio/x-m4a,audio/ogg,audio/webm"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const target = ruleUploadRef.current;
          e.target.value = '';
          if (file && target) {
            void uploadAudioFile(file, 'announcement', target.ruleId, target.lang);
          }
        }}
      />

      {/* Admin Header */}
      <div className="flex flex-col gap-4 border-b border-[#191C1B]/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-[#565D5A]">
            Signed in as <strong className="text-[#191C1B]">{adminUsername || 'Admin'}</strong> ·{' '}
            {state.pushSubscriberCount} Push Subscribers ·{' '}
            {state.ttsConfigured ? 'Gemini TTS Ready' : 'Browser Speech Fallback'}
          </p>
          <h1 className="font-display mt-1 text-3xl font-medium text-[#191C1B]">
            Admin Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveSettings()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Save Settings
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-[#191C1B]/15 bg-white px-4 py-2 text-sm font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-[#0F5132]/25 bg-[#0F5132]/8 text-[#0F5132]'
              : 'border-[#9A3412]/25 bg-[#9A3412]/8 text-[#9A3412]'
          }`}
        >
          {feedback.type === 'ok' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Responsive Admin Sidebar + Content Workspace */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[248px_minmax(0,1fr)] items-start">
        {/* Mobile Sidebar Toggle */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex w-full items-center justify-between rounded-xl border border-[#191C1B]/12 bg-white px-4 py-3 text-sm font-medium text-[#191C1B] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Menu className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
              Admin Navigation
            </span>
            {mobileMenuOpen ? (
              <X className="h-4 w-4 text-[#565D5A]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#565D5A]" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Sidebar Menu */}
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block lg:sticky lg:top-24 rounded-2xl border border-[#191C1B]/10 bg-white p-3 space-y-1`}
        >
          <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#9A6B25]">
            Management
          </p>
          {(
            [
              ['engine', 'Engine & Adhan', Radio],
              ['prayers', 'Prayer Times', Clock],
              ['rules', 'Reminder Rules', Volume2],
              ['timetable', 'Timetable & Dates', Calendar],
              ['pwa', 'PWA & Notices', Smartphone],
              ['portal', 'Website & Info', Globe],
              ['history', 'Log & Audio Files', History],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setMobileMenuOpen(false);
                  onTabRouteChange?.(id);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F5132] text-white'
                    : 'text-[#565D5A] hover:bg-[#F8F6F1] hover:text-[#191C1B]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}

          {/* Nested Settings -> Security Settings -> Change Password */}
          <div className="mt-3 border-t border-[#191C1B]/8 pt-3">
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#9A6B25] hover:bg-[#F8F6F1] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                Settings
              </span>
              {settingsMenuOpen ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {settingsMenuOpen && (
              <div className="mt-1 space-y-1 pl-3 border-l border-[#9A6B25]/25 ml-4">
                <button
                  type="button"
                  onClick={() => {
                    setTab('security');
                    setMobileMenuOpen(false);
                    onTabRouteChange?.('security');
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer ${
                    tab === 'security'
                      ? 'bg-[#0F5132]/10 text-[#0F5132]'
                      : 'text-[#565D5A] hover:bg-[#F8F6F1] hover:text-[#191C1B]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Security Settings</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('change-password');
                    setMobileMenuOpen(false);
                    onTabRouteChange?.('change-password');
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 pl-6 text-left text-xs font-medium transition-colors cursor-pointer ${
                    tab === 'change-password'
                      ? 'bg-[#0F5132] text-white'
                      : 'text-[#565D5A] hover:bg-[#F8F6F1] hover:text-[#191C1B]'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Change Password</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0 space-y-8">

      {/* TAB 1: Engine & Adhan */}
      {tab === 'engine' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6 rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8">
            <h2 className="font-display text-xl font-medium text-[#191C1B]">Core Alert Controls</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Mosque / Location Name</label>
                <input
                  type="text"
                  value={draftSettings.locationName}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, locationName: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Local Timezone</label>
                <select
                  value={draftSettings.timezone}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, timezone: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Default Language</label>
                <select
                  value={draftSettings.defaultLanguage}
                  onChange={(e) => {
                    const lang = e.target.value as VoiceLanguage;
                    setDraftSettings({ ...draftSettings, defaultLanguage: lang });
                    setEditLang(lang);
                  }}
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
                <label className="block text-xs font-medium text-[#565D5A]">Synthesis Voice</label>
                <select
                  value={draftSettings.geminiVoice}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      geminiVoice: e.target.value as GeminiVoiceName,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
                >
                  {GEMINI_VOICES.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#191C1B]/8 border-t border-b border-[#191C1B]/8">
              <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-[#191C1B]">Sehri Voice Alerts</p>
                  <p className="text-xs text-[#565D5A]">
                    Automatically announce pre-dawn countdowns and Fajr preparation cue.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.sehriAlertsEnabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, sehriAlertsEnabled: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#0F5132] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-[#191C1B]">Iftar Voice Alerts</p>
                  <p className="text-xs text-[#565D5A]">
                    Automatically announce 30, 15, 5 minute reminders and exact Iftar time.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.iftarAlertsEnabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, iftarAlertsEnabled: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#0F5132] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-[#191C1B]">Automatic Maghrib Adhan</p>
                  <p className="text-xs text-[#565D5A]">
                    Queue the complete Maghrib Adhan immediately after the exact Iftar announcement finishes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.autoAdhanEnabled}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, autoAdhanEnabled: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#0F5132] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-4 py-4 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-[#191C1B]">High-Quality Neural TTS</p>
                  <p className="text-xs text-[#565D5A]">
                    Synthesize and cache natural Bengali, Arabic, Urdu, and English WAV speech on the server.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftSettings.useGeminiTts}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, useGeminiTts: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#0F5132] cursor-pointer"
                />
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#565D5A]">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                  Master Playback Volume
                </span>
                <span className="font-mono tabular-nums text-[#191C1B]">
                  {Math.round(draftSettings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draftSettings.volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDraftSettings({ ...draftSettings, volume: v });
                  onVolumeChange(v);
                }}
                className="mt-2 h-2 w-full accent-[#0F5132] cursor-pointer"
              />
            </div>
          </div>

          {/* Right column: Maghrib Adhan Audio Upload */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-[#0F5132]">
                <Music className="h-5 w-5" aria-hidden="true" />
                <h2 className="font-display text-xl font-medium text-[#191C1B]">
                  Maghrib Adhan Audio
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#565D5A]">
                Upload the complete Maghrib Adhan MP3 (max 25 MB). It will be queued automatically
                right after the exact Iftar voice announcement completes.
              </p>

              <div className="rounded-lg bg-[#F8F6F1] p-4 text-sm">
                <p className="text-xs text-[#565D5A]">Active Adhan Track</p>
                <p className="mt-1 font-medium text-[#191C1B] truncate">
                  {state.settings.adhanAudioLabel || 'No MP3 uploaded yet (uses sanctuary chime cue)'}
                </p>
              </div>

              <input
                ref={adhanFileRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/x-m4a,audio/ogg,audio/webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void uploadAudioFile(file, 'adhan');
                }}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => adhanFileRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload Adhan MP3
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLocalPreview({
                      title: state.settings.adhanAudioLabel || 'Maghrib Adhan Cue',
                      text: '',
                      lang: draftSettings.defaultLanguage,
                      audioUrl: state.settings.adhanAudioFile
                        ? `/api/audio/file/${encodeURIComponent(state.settings.adhanAudioFile)}`
                        : null,
                      playAdhanAfter: !state.settings.adhanAudioFile,
                      adhanUrl: state.settings.adhanAudioFile
                        ? `/api/audio/file/${encodeURIComponent(state.settings.adhanAudioFile)}`
                        : null,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-lg border border-[#191C1B]/15 px-4 py-2 text-sm font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Preview
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-3">
              <h3 className="font-display text-lg font-medium text-[#191C1B]">
                Duplicate Prevention Reset
              </h3>
              <p className="text-xs leading-relaxed text-[#565D5A]">
                The scheduler logs every dispatched alert so page refreshes or restarts never repeat
                the same announcement. Reset today&apos;s locks only when testing schedule edits.
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetTodayLocks}
                className="inline-flex items-center gap-2 rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Today&apos;s Locks
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Reminder Rules */}
      {tab === 'rules' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#191C1B]/10 bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#565D5A]">Editing Script Language:</span>
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1">
                {(['bn', 'ar', 'ur', 'en'] as VoiceLanguage[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setEditLang(code)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      editLang === code
                        ? 'bg-white text-[#191C1B] shadow-sm'
                        : 'text-[#565D5A] hover:text-[#191C1B]'
                    }`}
                  >
                    {LANGUAGE_META[code].nativeName}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={newRuleEvent}
                onChange={(e) => setNewRuleEvent(e.target.value as AlertEventType)}
                className="rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 text-xs text-[#191C1B]"
              >
                <option value="sehri">Sehri</option>
                <option value="iftar">Iftar</option>
              </select>
              <input
                type="number"
                min={0}
                max={180}
                value={newRuleMinutes}
                onChange={(e) => setNewRuleMinutes(Number(e.target.value))}
                className="w-20 rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#191C1B]"
                aria-label="Minutes before"
              />
              <input
                type="text"
                value={newRuleLabel}
                onChange={(e) => setNewRuleLabel(e.target.value)}
                placeholder="Optional label"
                className="w-40 rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1.5 text-xs text-[#191C1B]"
              />
              <button
                type="button"
                onClick={addCustomRule}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F5132] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Interval
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {draftSettings.rules.map((rule) => {
              const assignedAudio = rule.audioFiles?.[editLang];
              const assignedUrl = assignedAudio
                ? `/api/audio/file/${encodeURIComponent(assignedAudio)}`
                : null;
              return (
                <div
                  key={rule.id}
                  className="rounded-xl border border-[#191C1B]/10 bg-white p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        aria-label={`Enable ${rule.label}`}
                        onChange={(e) => {
                          setDraftSettings({
                            ...draftSettings,
                            rules: draftSettings.rules.map((r) =>
                              r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                            ),
                          });
                        }}
                        className="h-4 w-4 accent-[#0F5132] cursor-pointer"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#191C1B]">{rule.label}</p>
                        <p className="text-xs text-[#565D5A] tabular-nums">
                          {rule.eventType === 'sehri' ? 'Sehri' : 'Iftar'} ·{' '}
                          {rule.minutesBefore === 0
                            ? 'Exact Time'
                            : `${rule.minutesBefore} min prior`}{' '}
                          · {assignedAudio ? `MP3: ${assignedAudio}` : 'Uses TTS engine'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rule.eventType === 'iftar' && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-[#565D5A] pr-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(rule.playAdhanAfter)}
                            onChange={(e) => {
                              setDraftSettings({
                                ...draftSettings,
                                rules: draftSettings.rules.map((r) =>
                                  r.id === rule.id ? { ...r, playAdhanAfter: e.target.checked } : r
                                ),
                              });
                            }}
                            className="h-3.5 w-3.5 accent-[#0F5132] cursor-pointer"
                          />
                          Play Adhan after
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          ruleUploadRef.current = { ruleId: rule.id, lang: editLang };
                          hiddenRuleFileInput.current?.click();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Upload MP3
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onLocalPreview({
                            title: rule.label,
                            text: rule.messages[editLang],
                            lang: editLang,
                            audioUrl: assignedUrl,
                            playAdhanAfter: Boolean(rule.playAdhanAfter),
                            adhanUrl: state.settings.adhanAudioFile
                              ? `/api/audio/file/${encodeURIComponent(state.settings.adhanAudioFile)}`
                              : null,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void triggerBroadcastTest(rule, editLang)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                        Broadcast Test
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${rule.label}`}
                        onClick={() =>
                          setDraftSettings({
                            ...draftSettings,
                            rules: draftSettings.rules.filter((r) => r.id !== rule.id),
                          })
                        }
                        className="rounded-lg p-1.5 text-[#565D5A] hover:bg-[#9A3412]/10 hover:text-[#9A3412] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="sr-only">
                      Announcement script in {LANGUAGE_META[editLang].name}
                    </label>
                    <textarea
                      rows={2}
                      dir={LANGUAGE_META[editLang].dir}
                      value={rule.messages[editLang] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftSettings({
                          ...draftSettings,
                          rules: draftSettings.rules.map((r) =>
                            r.id === rule.id
                              ? { ...r, messages: { ...r.messages, [editLang]: val } }
                              : r
                          ),
                        });
                      }}
                      className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Timetable & Per-Date Overrides */}
      {tab === 'timetable' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#191C1B]">
                Daily Ramadan Timetable
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={saveTimetable}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-medium text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Timetable
              </button>
            </div>

            <div className="max-h-[540px] overflow-y-auto rounded-xl border border-[#191C1B]/10 bg-white">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 bg-[#F8F6F1] border-b border-[#191C1B]/10 text-xs font-medium text-[#565D5A]">
                  <tr>
                    <th className="px-4 py-3">Day</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Sehri Ends</th>
                    <th className="px-4 py-3">Iftar Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#191C1B]/8">
                  {draftTimetable.map((row, idx) => (
                    <tr
                      key={row.date}
                      className={row.date === state.todayDate ? 'bg-[#0F5132]/[0.06]' : undefined}
                    >
                      <td className="px-4 py-2.5 font-medium tabular-nums text-[#191C1B]">
                        {row.day}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#565D5A]">
                        {row.date}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                          <input
                            type="time"
                            value={row.sehriEnd}
                            onChange={(e) => {
                              const next = [...draftTimetable];
                              next[idx] = { ...row, sehriEnd: e.target.value };
                              setDraftTimetable(next);
                            }}
                            className="rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="font-mono text-xs font-semibold text-[#191C1B] tabular-nums whitespace-nowrap">
                            {formatTimeDisplay(row.sehriEnd, '12h')}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                          <input
                            type="time"
                            value={row.iftarTime}
                            onChange={(e) => {
                              const next = [...draftTimetable];
                              next[idx] = { ...row, iftarTime: e.target.value };
                              setDraftTimetable(next);
                            }}
                            className="rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          <span className="font-mono text-xs font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                            {formatTimeDisplay(row.iftarTime, '12h')}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#0F5132]">
                <Calendar className="h-5 w-5" aria-hidden="true" />
                <h2 className="font-display text-xl font-medium text-[#191C1B]">
                  Date-Specific Voice Override
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#565D5A]">
                Set a different language or pause/enable alerts for specific Ramadan dates (e.g.
                Laylatul Qadr or Jummah).
              </p>

              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-[#565D5A]">Select Date</label>
                  <select
                    value={overrideDate}
                    onChange={(e) => setOverrideDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm font-mono tabular-nums"
                  >
                    {state.timetable.map((row) => (
                      <option key={row.date} value={row.date}>
                        Day {row.day} · {row.date}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center justify-between py-1 cursor-pointer">
                  <span className="text-xs font-medium text-[#191C1B]">
                    Enable voice schedule on this date
                  </span>
                  <input
                    type="checkbox"
                    checked={overrideEnabled}
                    onChange={(e) => setOverrideEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#0F5132] cursor-pointer"
                  />
                </label>

                <div>
                  <label className="block text-xs font-medium text-[#565D5A]">Override Language</label>
                  <select
                    value={overrideLang}
                    onChange={(e) => setOverrideLang(e.target.value as VoiceLanguage | '')}
                    className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                  >
                    <option value="">Use default ({LANGUAGE_META[state.settings.defaultLanguage].name})</option>
                    {(['bn', 'ar', 'ur', 'en'] as VoiceLanguage[]).map((code) => (
                      <option key={code} value={code}>
                        {LANGUAGE_META[code].name} ({LANGUAGE_META[code].nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#565D5A]">Sehri</label>
                    <select
                      value={overrideSehri}
                      onChange={(e) => setOverrideSehri(e.target.value as 'default' | 'on' | 'off')}
                      className="mt-1 w-full rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2 py-1.5 text-xs"
                    >
                      <option value="default">Default</option>
                      <option value="on">On</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#565D5A]">Iftar</label>
                    <select
                      value={overrideIftar}
                      onChange={(e) => setOverrideIftar(e.target.value as 'default' | 'on' | 'off')}
                      className="mt-1 w-full rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2 py-1.5 text-xs"
                    >
                      <option value="default">Default</option>
                      <option value="on">On</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#565D5A]">Adhan</label>
                    <select
                      value={overrideAdhan}
                      onChange={(e) => setOverrideAdhan(e.target.value as 'default' | 'on' | 'off')}
                      className="mt-1 w-full rounded border border-[#191C1B]/15 bg-[#F8F6F1] px-2 py-1.5 text-xs"
                    >
                      <option value="default">Default</option>
                      <option value="on">On</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#565D5A]">Note (optional)</label>
                  <input
                    type="text"
                    value={overrideNote}
                    onChange={(e) => setOverrideNote(e.target.value)}
                    placeholder="e.g., Arabic recitation night"
                    className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={saveDateOverride}
                  className="w-full rounded-lg bg-[#0F5132] py-2 text-sm font-medium text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Save Date Schedule
                </button>
              </div>
            </div>

            {Object.keys(state.settings.dateOverrides).length > 0 && (
              <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-3">
                <h3 className="text-sm font-semibold text-[#191C1B]">Active Date Overrides</h3>
                <div className="divide-y divide-[#191C1B]/8">
                  {Object.values(state.settings.dateOverrides).map((ov) => (
                    <div key={ov.date} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <span className="font-mono font-medium text-[#191C1B]">{ov.date}</span>
                        <span className="ml-2 text-[#565D5A]">
                          {ov.enabled === false
                            ? 'Paused'
                            : ov.language
                              ? LANGUAGE_META[ov.language].name
                              : 'Custom rules'}
                          {ov.note ? ` · ${ov.note}` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteDateOverride(ov.date)}
                        className="text-[#9A3412] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Prayer Times & Triple Date Management */}
      {tab === 'prayers' && (
        <AdminPrayerManagementTab
          state={state}
          adminToken={adminToken}
          onTokenInvalid={() => onTokenChange(null)}
          onStateUpdated={onStateUpdated}
          onToast={showToast}
        />
      )}

      {/* TAB: Website, Madrasa & Donation Info */}
      {tab === 'portal' && (
        <AdminPortalInfoTab
          state={state}
          adminToken={adminToken}
          onTokenInvalid={() => onTokenChange(null)}
          onStateUpdated={onStateUpdated}
          onToast={showToast}
        />
      )}

      {/* TAB: Settings -> Security Settings -> Change Password */}
      {(tab === 'security' || tab === 'change-password') && (
        <AdminSecurityTab
          adminToken={adminToken}
          focusSection={tab === 'change-password' ? 'change-password' : 'overview'}
          onTokenInvalid={() => onTokenChange(null)}
          onPasswordChangedRelogin={onPasswordChangedRelogin}
          onStateUpdated={onStateUpdated}
          onToast={showToast}
        />
      )}

      {/* TAB 4: PWA Settings & Madrasa Notices */}
      {tab === 'pwa' && (
        <AdminPwaSettingsTab
          state={state}
          adminToken={adminToken}
          onTokenInvalid={() => onTokenChange(null)}
          onStateUpdated={onStateUpdated}
          onToast={showToast}
        />
      )}

      {/* TAB 5: Log & Audio Library */}
      {tab === 'history' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-xl font-medium text-[#191C1B]">
              Recent Dispatched Alerts
            </h2>
            <div className="divide-y divide-[#191C1B]/8 rounded-xl border border-[#191C1B]/10 bg-white">
              {state.firedHistory.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#565D5A]">
                  No scheduled or test broadcasts have been dispatched yet.
                </p>
              ) : (
                state.firedHistory.map((item) => (
                  <div key={`${item.key}-${item.firedAt}`} className="p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#565D5A]">
                      <span className="font-medium text-[#191C1B]">
                        {item.eventType === 'sehri' ? 'Sehri' : 'Iftar'} ·{' '}
                        {item.minutesBefore === 0 ? 'Exact Time' : `${item.minutesBefore}m prior`} ·{' '}
                        {LANGUAGE_META[item.language].name}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDateTime12h(item.firedAt, state.settings.timezone)}
                      </span>
                    </div>
                    <p
                      dir={LANGUAGE_META[item.language].dir}
                      className="mt-1.5 text-sm text-[#565D5A]"
                    >
                      {item.text}
                    </p>
                    <p className="mt-1 text-xs text-[#565D5A] tabular-nums">
                      {item.source === 'manual_test' ? 'Manual test' : 'Scheduled'} · Push sent:{' '}
                      {item.pushSent}
                      {item.pushFailed > 0 ? ` · Failed: ${item.pushFailed}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-xl font-medium text-[#191C1B]">
              Uploaded Audio Library
            </h2>
            <div className="divide-y divide-[#191C1B]/8 rounded-xl border border-[#191C1B]/10 bg-white">
              {state.audioLibrary.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#565D5A]">
                  No MP3 files uploaded yet. Upload your Maghrib Adhan or custom voice recordings from
                  the Engine or Rules tabs.
                </p>
              ) : (
                state.audioLibrary.map((file) => (
                  <div key={file.filename} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#191C1B]">
                        {file.originalName}
                      </p>
                      <p className="text-xs text-[#565D5A] tabular-nums">
                        {file.purpose === 'adhan' ? 'Maghrib Adhan' : 'Announcement'} ·{' '}
                        {(file.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Play ${file.originalName}`}
                        onClick={() =>
                          onLocalPreview({
                            title: file.originalName,
                            text: '',
                            lang: state.settings.defaultLanguage,
                            audioUrl: file.url,
                          })
                        }
                        className="rounded-lg border border-[#191C1B]/15 p-2 text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${file.originalName}`}
                        onClick={() => void deleteAudioFile(file.filename)}
                        className="rounded-lg border border-[#191C1B]/15 p-2 text-[#9A3412] hover:bg-[#9A3412]/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
