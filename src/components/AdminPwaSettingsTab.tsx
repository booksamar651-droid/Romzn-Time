import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Pin,
  RefreshCw,
  Save,
  Send,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MadrasaNotice, PublicAppState, PushCategory, PwaConfig } from '../types';

interface AdminPwaSettingsTabProps {
  state: PublicAppState;
  adminToken: string;
  onTokenInvalid: () => void;
  onStateUpdated: (next: PublicAppState) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const PUSH_CATS: { id: PushCategory; label: string; desc: string }[] = [
  { id: 'sehri', label: 'Sehri Reminders', desc: 'Send scheduled pre-dawn Sehri push notifications.' },
  { id: 'iftar', label: 'Iftar Reminders', desc: 'Send scheduled Iftar countdown & time push alerts.' },
  { id: 'prayer', label: 'Prayer Time Reminders', desc: 'Send Fajr, Dhuhr, Asr, Maghrib & Isha push reminders.' },
  { id: 'notice', label: 'Madrasa Notices', desc: 'Allow urgent madrasa notice push broadcasts.' },
  { id: 'announcement', label: 'Ramadan Announcements', desc: 'Allow general Ramadan announcement pushes.' },
];

export const AdminPwaSettingsTab: React.FC<AdminPwaSettingsTabProps> = ({
  state,
  adminToken,
  onTokenInvalid,
  onStateUpdated,
  onToast,
}) => {
  const [draft, setDraft] = useState<PwaConfig>(() => structuredClone(state.pwaConfig));
  const [releaseNote, setReleaseNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Notice composer
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<'notice' | 'announcement' | 'prayer'>('notice');
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticePush, setNoticePush] = useState(true);

  const iconInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(structuredClone(state.pwaConfig));
  }, [state.pwaConfig]);

  const jsonHeaders = (): HeadersInit => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminToken}`,
  });

  const handleSavePwa = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/pwa', {
        method: 'PUT',
        headers: jsonHeaders(),
        body: JSON.stringify(draft),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not save PWA settings.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', 'PWA manifest, branding, and notification settings updated.');
    } catch {
      onToast('err', 'Network error saving PWA settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleIconUpload = async (file: File) => {
    const form = new FormData();
    form.append('icon', file);
    setSaving(true);
    try {
      const res = await fetch('/api/admin/pwa/icon', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: form,
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as { state?: PublicAppState; error?: string };
      if (!res.ok || !data.state) {
        onToast('err', data.error || 'Icon upload failed.');
        return;
      }
      onStateUpdated(data.state);
      onToast('ok', 'Custom application logo & manifest icon updated.');
    } catch {
      onToast('err', 'Network error uploading icon.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetIcon = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/pwa/icon', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not remove custom icon.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', 'Reverted to default Ramadan 1448 emerald crescent icons.');
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishUpdate = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/pwa/publish-update', {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ releaseNote }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not publish update.');
        return;
      }
      onStateUpdated(data);
      setReleaseNote('');
      onToast('ok', `Published update v${data.pwaConfig.appVersion} to all connected apps.`);
    } catch {
      onToast('err', 'Network error publishing update.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/notices', {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({
          title: noticeTitle,
          body: noticeBody,
          category: noticeCategory,
          pinned: noticePinned,
          sendPush: noticePush,
        }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as { state?: PublicAppState; notice?: MadrasaNotice; error?: string };
      if (!res.ok || !data.state) {
        onToast('err', data.error || 'Could not publish notice.');
        return;
      }
      onStateUpdated(data.state);
      setNoticeTitle('');
      setNoticeBody('');
      setNoticePinned(false);
      onToast(
        'ok',
        noticePush
          ? `Notice published and pushed to ${data.notice?.pushSent ?? 0} devices.`
          : 'Notice published to the portal.'
      );
    } catch {
      onToast('err', 'Network error publishing notice.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (notice: MadrasaNotice) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/notices/${encodeURIComponent(notice.id)}`, {
        method: 'PUT',
        headers: jsonHeaders(),
        body: JSON.stringify({ pinned: !notice.pinned }),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not update notice.');
        return;
      }
      onStateUpdated(data);
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/notices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: jsonHeaders(),
      });
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not delete notice.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', 'Notice removed.');
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendNoticePush = async (notice: MadrasaNotice) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/notices/${encodeURIComponent(notice.id)}/push`, {
        method: 'POST',
        headers: jsonHeaders(),
      });
      const data = (await res.json()) as { sent?: number; state?: PublicAppState; error?: string };
      if (!res.ok || !data.state) {
        onToast('err', data.error || 'Could not send push broadcast.');
        return;
      }
      onStateUpdated(data.state);
      onToast('ok', `Push notification sent to ${data.sent ?? 0} subscribers.`);
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* PWA Branding & Manifest Config */}
        <div className="lg:col-span-7 space-y-6 rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[#0F5132]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#191C1B]">
                PWA Manifest &amp; Branding
              </h2>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSavePwa()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save PWA Settings
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#565D5A]">Application Name</label>
              <input
                type="text"
                maxLength={60}
                value={draft.appName}
                onChange={(e) => setDraft({ ...draft, appName: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#565D5A]">
                Short Name (max 12 chars)
              </label>
              <input
                type="text"
                maxLength={12}
                value={draft.shortName}
                onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#565D5A]">Theme Color</label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={draft.themeColor}
                  onChange={(e) => setDraft({ ...draft, themeColor: e.target.value })}
                  className="h-9 w-12 cursor-pointer rounded border border-[#191C1B]/15 bg-white"
                />
                <input
                  type="text"
                  value={draft.themeColor}
                  onChange={(e) => setDraft({ ...draft, themeColor: e.target.value })}
                  className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-xs text-[#191C1B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#565D5A]">Splash Background</label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="color"
                  value={draft.backgroundColor}
                  onChange={(e) => setDraft({ ...draft, backgroundColor: e.target.value })}
                  className="h-9 w-12 cursor-pointer rounded border border-[#191C1B]/15 bg-white"
                />
                <input
                  type="text"
                  value={draft.backgroundColor}
                  onChange={(e) => setDraft({ ...draft, backgroundColor: e.target.value })}
                  className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-xs text-[#191C1B]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Manifest Description</label>
            <textarea
              rows={2}
              maxLength={260}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
            />
          </div>

          <label className="flex items-center justify-between gap-4 border-t border-[#191C1B]/8 pt-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#191C1B]">Show Install App Prompts</p>
              <p className="text-xs text-[#565D5A]">
                Display the Install App button and browser instructions across the public portal.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.installPromptEnabled}
              onChange={(e) => setDraft({ ...draft, installPromptEnabled: e.target.checked })}
              className="h-5 w-5 accent-[#0F5132] cursor-pointer"
            />
          </label>

          {/* Push Category Controls */}
          <div className="border-t border-[#191C1B]/8 pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#191C1B]">
              <Bell className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
              Server Push Notification Categories
            </h3>
            <div className="mt-3 divide-y divide-[#191C1B]/8">
              {PUSH_CATS.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center justify-between gap-4 py-2.5 cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-medium text-[#191C1B]">{cat.label}</p>
                    <p className="text-xs text-[#565D5A]">{cat.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.pushCategories[cat.id]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pushCategories: {
                          ...draft.pushCategories,
                          [cat.id]: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 accent-[#0F5132] cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Logo Upload & Publish App Update */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
            <h3 className="font-display text-lg font-medium text-[#191C1B]">
              App Logo &amp; Home Screen Icon
            </h3>
            <div className="flex items-center gap-4">
              <img
                src={state.pwaConfig.customIconUrl || '/pwa-192x192.png'}
                alt="Current PWA icon preview"
                className="h-16 w-16 rounded-2xl border border-[#191C1B]/10 object-cover bg-[#F8F6F1]"
              />
              <div className="min-w-0 flex-1 text-xs text-[#565D5A]">
                <p className="font-medium text-[#191C1B]">
                  {state.pwaConfig.customIconUrl ? 'Custom uploaded icon' : 'Default Royal Emerald crescent icon'}
                </p>
                <p className="mt-1">Upload a square PNG, JPG, or WebP (512×512 recommended, max 5 MB).</p>
              </div>
            </div>

            <input
              ref={iconInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleIconUpload(file);
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => iconInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Icon
              </button>
              {state.pwaConfig.customIconUrl && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleResetIcon()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/20 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Use Default
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-medium text-[#191C1B]">Publish App Update</h3>
              <span className="font-mono text-xs text-[#0F5132] tabular-nums">
                v{state.pwaConfig.appVersion}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#565D5A]">
              Increments the published portal version and notifies installed PWAs to refresh with the latest timetable and notices.
            </p>
            <input
              type="text"
              value={releaseNote}
              onChange={(e) => setReleaseNote(e.target.value)}
              placeholder="Release note (e.g., Updated Iftar timings)"
              className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublishUpdate()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Publish New Version
            </button>
          </div>
        </div>
      </div>

      {/* Madrasa Notices & Announcements Manager */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateNotice}
          className="lg:col-span-5 space-y-4 rounded-xl border border-[#191C1B]/10 bg-white p-6"
        >
          <h3 className="font-display text-xl font-medium text-[#191C1B]">
            Post Madrasa Notice / Announcement
          </h3>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Title</label>
            <input
              type="text"
              required
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="e.g., Taraweeh Schedule Change"
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Category</label>
            <select
              value={noticeCategory}
              onChange={(e) =>
                setNoticeCategory(e.target.value as 'notice' | 'announcement' | 'prayer')
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
            >
              <option value="notice">Important Madrasa Notice</option>
              <option value="announcement">Ramadan Announcement</option>
              <option value="prayer">Prayer Time Reminder</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Message</label>
            <textarea
              required
              rows={3}
              value={noticeBody}
              onChange={(e) => setNoticeBody(e.target.value)}
              placeholder="Write announcement details for students, musallis, and families..."
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm text-[#191C1B]"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[#191C1B]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={noticePinned}
                onChange={(e) => setNoticePinned(e.target.checked)}
                className="h-4 w-4 accent-[#0F5132]"
              />
              Pin to top
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={noticePush}
                onChange={(e) => setNoticePush(e.target.checked)}
                className="h-4 w-4 accent-[#0F5132]"
              />
              Send Web Push now ({state.pushSubscriberCount} subscribers)
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Publish Notice
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <h3 className="font-display text-xl font-medium text-[#191C1B]">
            Published Notices ({state.notices.length})
          </h3>
          <div className="divide-y divide-[#191C1B]/8 rounded-xl border border-[#191C1B]/10 bg-white">
            {state.notices.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#565D5A]">No notices published yet.</p>
            ) : (
              state.notices.map((n) => (
                <div key={n.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#0F5132] font-medium">
                        {n.category === 'prayer'
                          ? 'Prayer Reminder'
                          : n.category === 'announcement'
                            ? 'Ramadan Announcement'
                            : 'Madrasa Notice'}
                        {n.pinned ? ' · Pinned' : ''}
                        {typeof n.pushSent === 'number' && n.pushSent > 0
                          ? ` · Pushed to ${n.pushSent}`
                          : ''}
                      </p>
                      <h4 className="mt-1 font-medium text-[#191C1B]">{n.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#565D5A]">{n.body}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={n.pinned ? 'Unpin notice' : 'Pin notice'}
                        onClick={() => void handleTogglePin(n)}
                        className={`rounded-lg border border-[#191C1B]/15 p-2 cursor-pointer ${
                          n.pinned ? 'bg-[#0F5132] text-white' : 'text-[#565D5A] hover:bg-[#EFECE5]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Send push notification"
                        onClick={() => void handleSendNoticePush(n)}
                        className="rounded-lg border border-[#191C1B]/15 p-2 text-[#0F5132] hover:bg-[#EFECE5] cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete notice"
                        onClick={() => void handleDeleteNotice(n.id)}
                        className="rounded-lg border border-[#191C1B]/15 p-2 text-[#9A3412] hover:bg-[#9A3412]/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
