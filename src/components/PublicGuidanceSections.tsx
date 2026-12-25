import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Check,
  Copy,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  Sparkles,
} from 'lucide-react';
import { getDuaForRamadanDay, ISLAMIC_REMINDERS } from '../lib/islamicContent';
import type { PortalInfo, VoiceLanguage } from '../types';

interface PublicGuidanceSectionsProps {
  portalInfo: PortalInfo;
  ramadanDay: number;
  language: VoiceLanguage;
}

export const PublicGuidanceSections: React.FC<PublicGuidanceSectionsProps> = ({
  portalInfo,
  ramadanDay,
  language,
}) => {
  const [reminderIndex, setReminderIndex] = useState(
    Math.max(0, (ramadanDay - 1) % ISLAMIC_REMINDERS.length)
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const dua = portalInfo.customDailyDua?.arabic
    ? {
        title: 'Daily Ramadan Dua',
        occasion: {
          bn: 'আজকের নির্বাচিত দোয়া',
          ar: 'دعاء اليوم المختار',
          ur: 'آج کی منتخب دعا',
          en: "Today's Selected Supplication",
        },
        arabic: portalInfo.customDailyDua.arabic,
        transliteration: portalInfo.customDailyDua.transliteration,
        translations: portalInfo.customDailyDua.translations,
        reference: portalInfo.customDailyDua.reference,
      }
    : getDuaForRamadanDay(ramadanDay);

  const activeReminder = ISLAMIC_REMINDERS[reminderIndex % ISLAMIC_REMINDERS.length];

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const { madrasa, donation } = portalInfo;
  const hasBankDetails = Boolean(
    donation.bankName || donation.accountNumber || donation.ifscCode || donation.upiId
  );

  return (
    <div className="space-y-16">
      {/* Daily Dua & Islamic Reminders */}
      <section id="guidance" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daily Dua */}
        <div className="lg:col-span-7 rounded-2xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F5132]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Daily Dua · Day {ramadanDay}</span>
            </div>
            <h2 className="font-display mt-2 text-2xl font-medium text-[#191C1B]">
              {dua.occasion[language]}
            </h2>
            <p
              dir="rtl"
              className="mt-5 rounded-xl bg-[#F8F6F1] p-5 text-right text-2xl leading-[2.1] text-[#0F5132] font-medium"
            >
              {dua.arabic}
            </p>
            {dua.transliteration && (
              <p className="mt-3 text-xs italic leading-relaxed text-[#565D5A]">
                {dua.transliteration}
              </p>
            )}
            <p
              dir={language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}
              className="mt-3 text-sm leading-relaxed text-[#191C1B]"
            >
              {dua.translations[language] || dua.translations.en}
            </p>
          </div>
          {dua.reference && (
            <p className="mt-5 border-t border-[#191C1B]/8 pt-3 text-xs text-[#9A6B25] font-medium">
              Reference: {dua.reference}
            </p>
          )}
        </div>

        {/* Islamic Reminders */}
        <div className="lg:col-span-5 rounded-2xl border border-[#9A6B25]/25 bg-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9A6B25]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Islamic Reminder</span>
            </div>
            <h3
              dir={language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}
              className="font-display mt-2 text-xl font-medium text-[#191C1B]"
            >
              {activeReminder.topic[language]}
            </h3>
            <p
              dir={language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}
              className="mt-4 text-sm leading-relaxed text-[#565D5A]"
            >
              {activeReminder.text[language]}
            </p>
            <p className="mt-4 text-xs font-medium text-[#0F5132]">{activeReminder.source}</p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#191C1B]/8 pt-4">
            <span className="text-xs text-[#565D5A] tabular-nums">
              {(reminderIndex % ISLAMIC_REMINDERS.length) + 1} / {ISLAMIC_REMINDERS.length}
            </span>
            <button
              type="button"
              onClick={() => setReminderIndex((prev) => (prev + 1) % ISLAMIC_REMINDERS.length)}
              className="rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3.5 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors cursor-pointer"
            >
              Next Reminder
            </button>
          </div>
        </div>
      </section>

      {/* Madrasa Information & Donation Information */}
      <section id="madrasa" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Madrasa Information */}
        <div
          className={`${donation.enabled ? 'lg:col-span-6' : 'lg:col-span-12'} rounded-2xl border border-[#191C1B]/10 bg-white p-6 sm:p-8 space-y-5`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F5132]">
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Madrasa Information</span>
          </div>
          <div>
            <h2 className="font-display text-2xl font-medium text-[#191C1B]">{madrasa.name}</h2>
            {madrasa.arabicName && (
              <p dir="rtl" className="mt-1 text-base text-[#9A6B25]">
                {madrasa.arabicName}
              </p>
            )}
            {madrasa.tagline && (
              <p className="mt-1 text-xs text-[#565D5A]">{madrasa.tagline}</p>
            )}
          </div>
          <p
            dir={language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}
            className="text-sm leading-relaxed text-[#565D5A]"
          >
            {madrasa.description[language] || madrasa.description.en}
          </p>

          <dl className="divide-y divide-[#191C1B]/8 border-t border-[#191C1B]/8 text-xs">
            <div className="flex items-start gap-2.5 py-2.5">
              <MapPin className="mt-0.5 h-3.5 w-3.5 text-[#0F5132] shrink-0" aria-hidden="true" />
              <div>
                <dt className="sr-only">Address</dt>
                <dd className="text-[#191C1B]">{madrasa.address}</dd>
              </div>
            </div>
            {madrasa.phone && (
              <div className="flex items-center gap-2.5 py-2.5">
                <Phone className="h-3.5 w-3.5 text-[#0F5132] shrink-0" aria-hidden="true" />
                <dd className="font-mono text-[#191C1B] tabular-nums">{madrasa.phone}</dd>
              </div>
            )}
            {madrasa.email && (
              <div className="flex items-center gap-2.5 py-2.5">
                <Mail className="h-3.5 w-3.5 text-[#0F5132] shrink-0" aria-hidden="true" />
                <dd className="text-[#191C1B]">{madrasa.email}</dd>
              </div>
            )}
            {madrasa.establishedYear && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#565D5A]">Established</dt>
                <dd className="font-mono text-[#191C1B] tabular-nums">{madrasa.establishedYear}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Donation Information */}
        {donation.enabled && (
          <div
            id="donation"
            className="lg:col-span-6 rounded-2xl border border-[#9A6B25]/25 bg-white p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9A6B25]">
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
              <span>Donation &amp; Charity</span>
            </div>
            <div>
              <h2 className="font-display text-2xl font-medium text-[#191C1B]">{donation.title}</h2>
              {donation.subtitle && (
                <p className="mt-1 text-xs text-[#565D5A]">{donation.subtitle}</p>
              )}
            </div>

            {donation.purposes.length > 0 && (
              <ul className="grid grid-cols-1 gap-1.5 text-xs text-[#191C1B] sm:grid-cols-2">
                {donation.purposes.map((purpose) => (
                  <li key={purpose} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#0F5132] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{purpose}</span>
                  </li>
                ))}
              </ul>
            )}

            {hasBankDetails ? (
              <div className="rounded-xl border border-[#191C1B]/10 bg-[#F8F6F1] p-4 space-y-2 text-xs">
                {donation.accountName && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#565D5A]">Account Name</span>
                    <span className="font-medium text-[#191C1B] text-right">
                      {donation.accountName}
                    </span>
                  </div>
                )}
                {donation.bankName && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#565D5A]">Bank</span>
                    <span className="font-medium text-[#191C1B]">{donation.bankName}</span>
                  </div>
                )}
                {donation.accountNumber && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#565D5A]">Account No.</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('acct', donation.accountNumber)}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F5132] tabular-nums cursor-pointer"
                    >
                      {donation.accountNumber}
                      {copiedKey === 'acct' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-60" />
                      )}
                    </button>
                  </div>
                )}
                {donation.ifscCode && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#565D5A]">IFSC / Code</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('ifsc', donation.ifscCode)}
                      className="inline-flex items-center gap-1.5 font-mono font-medium text-[#191C1B] tabular-nums cursor-pointer"
                    >
                      {donation.ifscCode}
                      {copiedKey === 'ifsc' ? (
                        <Check className="h-3 w-3 text-[#0F5132]" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-60" />
                      )}
                    </button>
                  </div>
                )}
                {donation.upiId && (
                  <div className="flex items-center justify-between gap-3 border-t border-[#191C1B]/8 pt-2">
                    <span className="text-[#565D5A]">UPI ID</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('upi', donation.upiId)}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F5132] cursor-pointer"
                    >
                      {donation.upiId}
                      {copiedKey === 'upi' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-60" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#191C1B]/10 bg-[#F8F6F1] p-4 text-xs leading-relaxed text-[#565D5A]">
                {donation.note ||
                  'Official bank account and UPI contribution details will be published here by the madrasa administration.'}
              </div>
            )}

            {hasBankDetails && donation.note && (
              <p className="text-[11px] leading-relaxed text-[#565D5A]">{donation.note}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
