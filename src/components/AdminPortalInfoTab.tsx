import React, { useEffect, useState } from 'react';
import { Building2, HeartHandshake, Save } from 'lucide-react';
import type { PortalInfo, PublicAppState } from '../types';

interface AdminPortalInfoTabProps {
  state: PublicAppState;
  adminToken: string;
  onTokenInvalid: () => void;
  onStateUpdated: (next: PublicAppState) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export const AdminPortalInfoTab: React.FC<AdminPortalInfoTabProps> = ({
  state,
  adminToken,
  onTokenInvalid,
  onStateUpdated,
  onToast,
}) => {
  const [draft, setDraft] = useState<PortalInfo>(() => structuredClone(state.portalInfo));
  const [purposesText, setPurposesText] = useState(() =>
    state.portalInfo.donation.purposes.join('\n')
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(structuredClone(state.portalInfo));
    setPurposesText(state.portalInfo.donation.purposes.join('\n'));
  }, [state.portalInfo]);

  const handleSave = async () => {
    setBusy(true);
    try {
      const payload: PortalInfo = {
        ...draft,
        donation: {
          ...draft.donation,
          purposes: purposesText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean),
        },
      };
      const res = await fetch('/api/admin/portal-info', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as PublicAppState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not save website information.');
        return;
      }
      onStateUpdated(data);
      onToast('ok', 'Public Madrasa & Donation information saved.');
    } catch {
      onToast('err', 'Network error while saving website information.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-medium text-[#191C1B]">
            Website, Madrasa &amp; Donation Information
          </h2>
          <p className="text-xs text-[#565D5A]">
            Changes here update the public website immediately for visitors, students, and guardians.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          Save Website Info
        </button>
      </div>

      {/* Madrasa Information */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2 text-[#0F5132]">
          <Building2 className="h-4 w-4" aria-hidden="true" />
          <h3 className="font-display text-lg font-medium text-[#191C1B]">Madrasa Information</h3>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Institution Name</label>
            <input
              type="text"
              value={draft.madrasa.name}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, name: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Arabic Name</label>
            <input
              type="text"
              dir="rtl"
              value={draft.madrasa.arabicName}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, arabicName: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#565D5A]">Address</label>
            <input
              type="text"
              value={draft.madrasa.address}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, address: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Contact Phone</label>
            <input
              type="text"
              value={draft.madrasa.phone}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, phone: e.target.value } })
              }
              placeholder="+91 ..."
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Contact Email</label>
            <input
              type="email"
              value={draft.madrasa.email}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, email: e.target.value } })
              }
              placeholder="office@example.org"
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Established Year</label>
            <input
              type="text"
              value={draft.madrasa.establishedYear}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  madrasa: { ...draft.madrasa, establishedYear: e.target.value },
                })
              }
              placeholder="e.g. 1995"
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Official Website</label>
            <input
              type="url"
              value={draft.madrasa.website}
              onChange={(e) =>
                setDraft({ ...draft, madrasa: { ...draft.madrasa, website: e.target.value } })
              }
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="inline-flex items-center gap-2 cursor-pointer mb-2">
              <input
                type="checkbox"
                checked={draft.madrasa.bannerVisible}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    madrasa: { ...draft.madrasa, bannerVisible: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-[#0F5132]"
              />
              <span className="text-xs font-semibold text-[#191C1B]">
                Show top announcement banner on public website
              </span>
            </label>
            <input
              type="text"
              value={draft.madrasa.bannerMessage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  madrasa: { ...draft.madrasa, bannerMessage: e.target.value },
                })
              }
              placeholder="Optional Ramadan announcement banner text..."
              className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Donation Information */}
      <section className="rounded-xl border border-[#9A6B25]/25 bg-white p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#9A6B25]">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            <h3 className="font-display text-lg font-medium text-[#191C1B]">
              Donation Information
            </h3>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-[#191C1B]">
            <input
              type="checkbox"
              checked={draft.donation.enabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  donation: { ...draft.donation, enabled: e.target.checked },
                })
              }
              className="h-4 w-4 accent-[#0F5132]"
            />
            Visible on Public Site
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Title</label>
            <input
              type="text"
              value={draft.donation.title}
              onChange={(e) =>
                setDraft({ ...draft, donation: { ...draft.donation, title: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Account Name</label>
            <input
              type="text"
              value={draft.donation.accountName}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  donation: { ...draft.donation, accountName: e.target.value },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Bank Name</label>
            <input
              type="text"
              value={draft.donation.bankName}
              onChange={(e) =>
                setDraft({ ...draft, donation: { ...draft.donation, bankName: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">Account Number</label>
            <input
              type="text"
              value={draft.donation.accountNumber}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  donation: { ...draft.donation, accountNumber: e.target.value },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">IFSC / Routing Code</label>
            <input
              type="text"
              value={draft.donation.ifscCode}
              onChange={(e) =>
                setDraft({ ...draft, donation: { ...draft.donation, ifscCode: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#565D5A]">UPI ID (optional)</label>
            <input
              type="text"
              value={draft.donation.upiId}
              onChange={(e) =>
                setDraft({ ...draft, donation: { ...draft.donation, upiId: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#565D5A]">
              Donation Purposes (one per line)
            </label>
            <textarea
              rows={3}
              value={purposesText}
              onChange={(e) => setPurposesText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#565D5A]">Note</label>
            <input
              type="text"
              value={draft.donation.note}
              onChange={(e) =>
                setDraft({ ...draft, donation: { ...draft.donation, note: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
