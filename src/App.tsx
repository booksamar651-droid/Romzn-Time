import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AdminVoicePanel, type AdminTab } from './components/AdminVoicePanel';
import { AudioNowPlayingBar } from './components/AudioNowPlayingBar';
import { PublicPortal } from './components/PublicPortal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePersonalPreferences } from './hooks/usePersonalPreferences';
import { usePushNotifications } from './hooks/usePushNotifications';
import { audioQueue, type AudioQueueItem, type AudioQueueSnapshot } from './lib/audioQueue';
import {
  LANGUAGE_META,
  type PublicAppState,
  type ScheduledAlertInstance,
  type VoiceLanguage,
} from './types';

interface TriggeredSsePayload {
  title: string;
  body: string;
  alertType: 'sehri' | 'iftar';
  lang: VoiceLanguage;
  audioUrl?: string | null;
  playAdhan?: boolean;
  adhanUrl?: string | null;
  minutesBefore?: number;
  volume?: number;
  key: string;
}

const OFFLINE_CACHE_KEY = 'jamia_ramadan_offline_state_v1';

type AppRoute =
  | '/'
  | '/admin/login'
  | '/admin/dashboard'
  | '/admin/settings/security'
  | '/admin/settings/security/change-password';

function normalizeRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin/login') return '/admin/login';
  if (clean === '/admin/settings/security/change-password') {
    return '/admin/settings/security/change-password';
  }
  if (clean === '/admin/settings/security') return '/admin/settings/security';
  if (clean === '/admin/dashboard' || clean === '/admin') return '/admin/dashboard';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizeRoute(window.location.pathname)
  );
  const [appState, setAppState] = useState<PublicAppState | null>(() => {
    try {
      const cached = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      if (!cached) return null;
      const parsed = JSON.parse(cached) as Partial<PublicAppState>;
      if (!parsed.prayerSettings || !parsed.todayPrayerSchedule || !parsed.tomorrowPrayerSchedule || !parsed.yesterdayPrayerSchedule || !parsed.portalInfo) {
        return null;
      }
      return parsed as PublicAppState;
    } catch {
      return null;
    }
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [authFlash, setAuthFlash] = useState<string | null>(null);
  const [audioSnap, setAudioSnap] = useState<AudioQueueSnapshot>(() => audioQueue.getSnapshot());
  const [updateBanner, setUpdateBanner] = useState<{ version?: string; note?: string } | null>(null);
  const isOnline = useOnlineStatus();

  const navigate = useCallback(
    (to: AppRoute, replace = false) => {
      if (window.location.pathname !== to) {
        if (replace) {
          window.history.replaceState({}, '', to);
        } else {
          window.history.pushState({}, '', to);
        }
      }
      setRoute(to);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  useEffect(() => {
    const onPop = () => setRoute(normalizeRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Protect admin routes: unauthorized visitors are redirected immediately to /admin/login
  useEffect(() => {
    const isProtectedAdmin =
      route === '/admin/dashboard' ||
      route === '/admin/settings/security' ||
      route === '/admin/settings/security/change-password';
    if (isProtectedAdmin && !adminToken) {
      navigate('/admin/login', true);
    }
  }, [route, adminToken, navigate]);

  const handlePasswordChangedRelogin = useCallback(
    (message: string) => {
      setAdminToken(null);
      setAdminUsername(null);
      setAuthFlash(message);
      navigate('/admin/login', true);
    },
    [navigate]
  );

  const handleAdminTabRoute = useCallback(
    (nextTab: AdminTab) => {
      if (nextTab === 'change-password') {
        navigate('/admin/settings/security/change-password', true);
      } else if (nextTab === 'security') {
        navigate('/admin/settings/security', true);
      } else {
        navigate('/admin/dashboard', true);
      }
    },
    [navigate]
  );

  const pushState = usePushNotifications(appState?.vapidPublicKey ?? '');
  const {
    prefs: personalPrefs,
    savedAt: personalSavedAt,
    updatePrefs: updatePersonalPrefs,
    saveExplicit: savePersonalPrefs,
    toggleInterval: togglePersonalInterval,
    toggleCategory: togglePersonalCategory,
    resetToDefaults: resetPersonalPrefs,
  } = usePersonalPreferences(appState?.settings ?? null, appState?.prayerSettings ?? null);

  // Subscribe to AudioQueue snapshots
  useEffect(() => {
    return audioQueue.subscribe(setAudioSnap);
  }, []);

  // Sync dynamic document title & theme color with Admin PWA config
  useEffect(() => {
    if (!appState?.pwaConfig) return;
    document.title = appState.pwaConfig.appName;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', appState.pwaConfig.themeColor);
    }
  }, [appState?.pwaConfig.appName, appState?.pwaConfig.themeColor]);

  // Keep personal volume in sync with AudioQueue
  useEffect(() => {
    if (personalPrefs) {
      audioQueue.setVolume(personalPrefs.volume);
    }
  }, [personalPrefs?.volume]);

  const persistOfflineState = useCallback((data: PublicAppState) => {
    try {
      window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Load initial server state & auto-sync when connectivity returns
  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('Unable to load Ramadan schedule.');
      const data = (await res.json()) as PublicAppState;
      setAppState(data);
      persistOfflineState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message || 'Could not reach server.');
    }
  }, [persistOfflineState]);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  // Automatic synchronization whenever internet returns
  useEffect(() => {
    if (isOnline) {
      void fetchState();
    }
  }, [isOnline, fetchState]);

  // Listen for Service Worker waiting update event
  useEffect(() => {
    const handler = () => {
      setUpdateBanner({ note: 'A new version of the portal is ready to install.' });
    };
    window.addEventListener('noor:sw-update-ready', handler);
    return () => window.removeEventListener('noor:sw-update-ready', handler);
  }, []);

  // Queue incoming live alert strictly sequentially (announcement -> Adhan), respecting device personal prefs
  const enqueueTriggeredAlert = useCallback(
    (payload: TriggeredSsePayload, force = false) => {
      const snap = audioQueue.getSnapshot();
      if (!force && !snap.enabled) return;

      // Respect visitor's device-only preferences on scheduled alerts
      if (!force && personalPrefs) {
        if (payload.alertType === 'sehri' && !personalPrefs.sehriAlertsEnabled) return;
        if (payload.alertType === 'iftar' && !personalPrefs.iftarAlertsEnabled) return;
        if (typeof payload.minutesBefore === 'number') {
          const allowedIntervals =
            payload.alertType === 'sehri'
              ? personalPrefs.sehriIntervals
              : personalPrefs.iftarIntervals;
          if (!allowedIntervals.includes(payload.minutesBefore)) return;
        }
      }

      const effectiveLang = !force && personalPrefs ? personalPrefs.language : payload.lang;
      const allowAdhan = force ? Boolean(payload.playAdhan) : Boolean(payload.playAdhan && (personalPrefs?.adhanEnabled ?? true));

      const items: AudioQueueItem[] = [];
      if (payload.audioUrl && (force || effectiveLang === payload.lang)) {
        items.push({
          id: `${payload.key}-voice`,
          title: payload.title,
          subtitle: payload.body,
          kind: 'url',
          url: payload.audioUrl,
        });
      } else if (payload.body) {
        items.push({
          id: `${payload.key}-voice`,
          title: payload.title,
          subtitle: payload.body,
          kind: 'tts',
          text: payload.body,
          lang: effectiveLang,
          voice: appState?.settings.geminiVoice ?? 'Charon',
          useGeminiTts: appState?.settings.useGeminiTts ?? true,
        });
      }

      if (allowAdhan) {
        if (payload.adhanUrl) {
          items.push({
            id: `${payload.key}-adhan`,
            title: 'Maghrib Adhan',
            subtitle: appState?.settings.adhanAudioLabel || 'Full Adhan audio',
            kind: 'url',
            url: payload.adhanUrl,
          });
        } else {
          items.push({
            id: `${payload.key}-adhan-cue`,
            title: 'Maghrib Adhan Cue',
            subtitle: 'Upload complete Adhan MP3 in Admin Panel',
            kind: 'adhan-tone',
          });
        }
      }

      audioQueue.enqueue(items, force);
    },
    [
      appState?.settings.adhanAudioLabel,
      appState?.settings.geminiVoice,
      appState?.settings.useGeminiTts,
      personalPrefs,
    ]
  );

  // Connect Server-Sent Events stream for real-time server scheduler alerts & PWA updates
  useEffect(() => {
    const es = new EventSource('/api/events/stream');

    es.addEventListener('state_updated', (ev) => {
      try {
        const next = JSON.parse((ev as MessageEvent).data) as PublicAppState;
        setAppState(next);
        persistOfflineState(next);
      } catch {
        // ignore malformed frame
      }
    });

    es.addEventListener('pwa_update_available', (ev) => {
      try {
        const info = JSON.parse((ev as MessageEvent).data) as {
          version?: string;
          releaseNote?: string;
        };
        setUpdateBanner({ version: info.version, note: info.releaseNote });
      } catch {
        setUpdateBanner({ note: 'A new update has been published.' });
      }
    });

    es.addEventListener('alert_triggered', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as TriggeredSsePayload;
        enqueueTriggeredAlert(payload, false);
      } catch {
        // ignore malformed frame
      }
    });

    return () => {
      es.close();
    };
  }, [enqueueTriggeredAlert, persistOfflineState]);

  // Listen to messages from Service Worker push events when app tab is open
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'NOOR_NOTIFICATION_CLICK' && event.data?.payload) {
        const p = event.data.payload as TriggeredSsePayload;
        if (p.alertType === 'sehri' || p.alertType === 'iftar') {
          enqueueTriggeredAlert(p, true);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handler);
    };
  }, [enqueueTriggeredAlert]);

  const handleApplyUpdate = async () => {
    setUpdateBanner(null);
    if (window.__applySwUpdate) {
      await window.__applySwUpdate();
    }
    await fetchState();
    window.location.reload();
  };

  const handleEnableVoiceAlerts = async () => {
    const ok = await audioQueue.enableAndUnlock();
    if (ok && appState) {
      const lang = personalPrefs?.language ?? appState.settings.defaultLanguage;
      const welcome: Record<VoiceLanguage, string> = {
        bn: 'জামিয়া ইসলামিয়া রমজান ১৪৪৮ ভয়েস সিস্টেম চালু হয়েছে। সেহেরি ও ইফতারের সময় স্বয়ংক্রিয়ভাবে ঘোষণা প্রচারিত হবে।',
        ar: 'تم تفعيل نظام التنبيه الصوتي لرمضان ١٤٤٨. سيتم تشغيل إعلانات السحور والإفطار تلقائياً.',
        ur: 'رمضان ۱۴۴۸ وائس سسٹم فعال ہو گیا ہے۔ سحری اور افطار کے اعلانات خودکار طور پر سنائے جائیں گے۔',
        en: 'Voice alerts are enabled for Ramadan 1448. Scheduled Sehri and Iftar announcements will play while this app is open.',
      };
      audioQueue.enqueue({
        id: `unlock-${Date.now()}`,
        title: `Voice Alerts Enabled · ${LANGUAGE_META[lang].name}`,
        subtitle: welcome[lang],
        kind: 'tts',
        text: welcome[lang],
        lang,
        voice: appState.settings.geminiVoice,
        useGeminiTts: appState.settings.useGeminiTts,
      });
    }
  };

  const handlePreviewAlert = (alert: ScheduledAlertInstance, langOverride?: VoiceLanguage) => {
    if (!appState) return;
    const lang = langOverride ?? alert.language;
    const rule = appState.settings.rules.find((r) => r.id === alert.ruleId);
    const text = rule?.messages[lang] || alert.text;
    const customFile = rule?.audioFiles?.[lang];
    const audioUrl = customFile
      ? `/api/audio/file/${encodeURIComponent(customFile)}`
      : lang === alert.language
        ? alert.audioUrl
        : null;

    enqueueTriggeredAlert(
      {
        key: `preview-${Date.now()}`,
        title: `${alert.eventType === 'sehri' ? 'Sehri' : 'Iftar'} Preview · ${
          alert.minutesBefore === 0 ? 'Exact Time' : `${alert.minutesBefore}m prior`
        }`,
        body: text,
        alertType: alert.eventType,
        lang,
        audioUrl,
        playAdhan: alert.playAdhanAfter,
        adhanUrl: alert.adhanUrl,
      },
      true
    );
  };

  const handleTestIftarSequence = (lang: VoiceLanguage) => {
    if (!appState) return;
    const iftarZero =
      appState.settings.rules.find((r) => r.eventType === 'iftar' && r.minutesBefore === 0) ||
      appState.settings.rules.find((r) => r.eventType === 'iftar');
    const text =
      iftarZero?.messages[lang] ||
      'আলহামদুলিল্লাহ! ইফতারের সময় হয়ে গিয়েছে। এখন মাগরিবের আজান হচ্ছে।';
    const customFile = iftarZero?.audioFiles?.[lang];
    const adhanUrl = appState.settings.adhanAudioFile
      ? `/api/audio/file/${encodeURIComponent(appState.settings.adhanAudioFile)}`
      : null;

    enqueueTriggeredAlert(
      {
        key: `iftar-seq-${Date.now()}`,
        title: 'Iftar Announcement & Adhan Sequence',
        body: text,
        alertType: 'iftar',
        lang,
        audioUrl: customFile ? `/api/audio/file/${encodeURIComponent(customFile)}` : null,
        playAdhan: true,
        adhanUrl,
      },
      true
    );
  };

  const handleLocalPreview = (params: {
    title: string;
    text: string;
    lang: VoiceLanguage;
    audioUrl?: string | null;
    playAdhanAfter?: boolean;
    adhanUrl?: string | null;
  }) => {
    enqueueTriggeredAlert(
      {
        key: `admin-preview-${Date.now()}`,
        title: params.title,
        body: params.text,
        alertType: 'iftar',
        lang: params.lang,
        audioUrl: params.audioUrl,
        playAdhan: params.playAdhanAfter,
        adhanUrl: params.adhanUrl,
      },
      true
    );
  };

  // Dedicated standalone Admin Login route (/admin/login)
  if (route === '/admin/login') {
    if (!appState) {
      return (
        <div className="min-h-screen bg-[#F8F6F1] flex items-center justify-center px-6">
          <div className="w-full max-w-md h-80 animate-pulse rounded-2xl bg-[#EFECE5]" />
        </div>
      );
    }
    return (
      <AdminLoginPage
        state={appState}
        flashMessage={authFlash}
        onClearFlash={() => setAuthFlash(null)}
        onAuthenticated={(token, username) => {
          setAdminToken(token);
          setAdminUsername(username);
          setAuthFlash(null);
          navigate('/admin/dashboard', true);
        }}
        onBackToPublic={() => navigate('/')}
      />
    );
  }

  const isAdminRoute =
    (route === '/admin/dashboard' ||
      route === '/admin/settings/security' ||
      route === '/admin/settings/security/change-password') &&
    Boolean(adminToken);

  return (
    <div className="min-h-screen bg-[#F8F6F1] text-[#191C1B]">
      {/* Strict 3-zone Top Bar Contract — completely separate Public vs Admin chrome */}
      <header className="sticky top-0 z-30 border-b border-[#191C1B]/10 bg-[#F8F6F1]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href={isAdminRoute ? '/admin/dashboard' : '#countdowns'}
            onClick={(e) => {
              e.preventDefault();
              if (isAdminRoute) {
                navigate('/admin/dashboard');
              } else {
                navigate('/');
              }
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#0F5132] whitespace-nowrap shrink-0"
          >
            {appState?.pwaConfig.shortName || 'Ramadan 1448'}
          </a>

          {isAdminRoute ? (
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#565D5A]">
              <button
                type="button"
                onClick={() => navigate('/admin/dashboard')}
                className={`hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  route === '/admin/dashboard' ? 'text-[#0F5132] font-semibold' : ''
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/settings/security')}
                className={`hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  route === '/admin/settings/security' ? 'text-[#0F5132] font-semibold' : ''
                }`}
              >
                Security Settings
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#565D5A]">
              <a
                href="#countdowns"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Countdowns
              </a>
              <a
                href="#prayers"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Prayers
              </a>
              <a
                href="#timetable"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Timetable
              </a>
              <a
                href="#guidance"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Dua
              </a>
              <a
                href="#notices"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Notices
              </a>
              <a
                href="#madrasa"
                className="hover:text-[#191C1B] transition-colors whitespace-nowrap shrink-0"
              >
                Madrasa
              </a>
            </nav>
          )}

          {isAdminRoute ? (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Public View
            </button>
          ) : (
            <a
              href="#personal"
              className="rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0"
            >
              My Settings
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pt-8">
        {loadError && !appState ? (
          <div className="rounded-xl border border-[#9A3412]/20 bg-white p-10 text-center">
            <h1 className="font-display text-2xl text-[#191C1B]">Unable to load Ramadan timetable</h1>
            <p className="mt-2 text-sm text-[#565D5A]">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchState()}
              className="mt-5 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-medium text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !appState ? (
          <div className="space-y-8 py-8" aria-busy="true">
            <div className="h-[340px] w-full animate-pulse rounded-2xl bg-[#EFECE5]" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-xl bg-[#EFECE5]" />
              ))}
            </div>
          </div>
        ) : isAdminRoute && adminToken ? (
          <AdminVoicePanel
            state={appState}
            adminToken={adminToken}
            adminUsername={adminUsername}
            initialTab={
              route === '/admin/settings/security/change-password'
                ? 'change-password'
                : route === '/admin/settings/security'
                  ? 'security'
                  : 'engine'
            }
            onTabRouteChange={handleAdminTabRoute}
            onTokenChange={(nextToken) => {
              setAdminToken(nextToken);
              if (!nextToken) {
                setAdminUsername(null);
                navigate('/admin/login', true);
              }
            }}
            onPasswordChangedRelogin={handlePasswordChangedRelogin}
            onStateUpdated={(next) => {
              setAppState(next);
              persistOfflineState(next);
            }}
            onLocalPreview={handleLocalPreview}
            onVolumeChange={(v) => audioQueue.setVolume(v)}
          />
        ) : (
          <PublicPortal
            state={appState}
            audioSnapshot={audioSnap}
            personalPrefs={personalPrefs}
            personalSavedAt={personalSavedAt}
            onUpdatePersonalPrefs={updatePersonalPrefs}
            onSavePersonalPrefs={savePersonalPrefs}
            onTogglePersonalInterval={togglePersonalInterval}
            onTogglePersonalCategory={togglePersonalCategory}
            onResetPersonalPrefs={resetPersonalPrefs}
            onPersonalVolumeChange={(v) => audioQueue.setVolume(v)}
            pushState={pushState}
            onEnableVoiceAlerts={() => void handleEnableVoiceAlerts()}
            onDisableVoiceAlerts={() => audioQueue.disable()}
            onPreviewAlert={handlePreviewAlert}
            onTestIftarSequence={handleTestIftarSequence}
            onOpenAdmin={() => navigate('/admin/login')}
          />
        )}
      </main>

      <footer className="border-t border-[#191C1B]/10 bg-[#F8F6F1]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-8 text-xs text-[#565D5A] sm:flex-row sm:items-center sm:justify-between">
          <p>
            {appState?.portalInfo.madrasa.name || 'Jamia Islamia Madinatul Uloom Kharibari'} ·{' '}
            {appState?.pwaConfig.appName || 'Ramadan 1448 - Jamia Islamia'}
          </p>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              {appState
                ? `${appState.prayerSettings.timezone} · v${appState.pwaConfig.appVersion} · Day ${appState.nextIftar?.ramadanDay ?? 1}`
                : 'Installable PWA'}
            </span>
            {!isAdminRoute && (
              <a
                href="/admin/login"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/admin/login');
                }}
                className="text-[#565D5A] hover:text-[#0F5132] underline-offset-2 hover:underline transition-colors"
              >
                Admin Login
              </a>
            )}
          </div>
        </div>
      </footer>

      {!isOnline && (
        <div className="fixed top-20 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-lg bg-[#9A6B25] px-4 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Offline Mode — Viewing last saved timetable
        </div>
      )}

      {updateBanner && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center justify-between gap-4 rounded-xl border border-[#0F5132]/25 bg-white px-4 py-3 text-sm shadow-xl"
        >
          <div className="min-w-0">
            <p className="font-semibold text-[#0F5132]">
              Update Ready{updateBanner.version ? ` (v${updateBanner.version})` : ''}
            </p>
            {updateBanner.note && (
              <p className="truncate text-xs text-[#565D5A]">{updateBanner.note}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleApplyUpdate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      )}

      <AudioNowPlayingBar
        snapshot={audioSnap}
        onSkip={() => audioQueue.skip()}
        onStop={() => audioQueue.stopAll()}
        onVolumeChange={(v) => audioQueue.setVolume(v)}
        onUnlock={() => void handleEnableVoiceAlerts()}
      />
    </div>
  );
}
