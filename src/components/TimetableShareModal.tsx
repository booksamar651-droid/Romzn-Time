import React, { useState } from 'react';
import { Check, Copy, Download, MessageCircle, Printer, Share2, X } from 'lucide-react';
import { formatTimeDisplay, getPrayerDisplayName } from '../lib/calendar';
import type { DailyPrayerSchedule, PrayerKey, TimeFormat } from '../types';

interface TimetableShareModalProps {
  open: boolean;
  onClose: () => void;
  appName: string;
  locationLabel: string;
  timezone: string;
  timeFormat: TimeFormat;
  gregorianDate: string;
  hijriDate: string;
  bengaliDate: string;
  schedule: DailyPrayerSchedule;
  banglaAdjustment: number;
  hijriAdjustment: number;
  sourceLabel: string;
  moonSightingConfirmed: boolean;
}

const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const TimetableShareModal: React.FC<TimetableShareModalProps> = ({
  open,
  onClose,
  appName,
  locationLabel,
  timezone,
  timeFormat,
  gregorianDate,
  hijriDate,
  bengaliDate,
  schedule,
  banglaAdjustment,
  hijriAdjustment,
  sourceLabel,
  moonSightingConfirmed,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const formatLabel = timeFormat === '12h' ? '12-Hour (AM/PM)' : '24-Hour';

  const shareText = [
    `${appName}`,
    `Location: ${locationLabel} (${timezone})`,
    `Format: ${formatLabel} · Source: ${sourceLabel}`,
    `${gregorianDate}`,
    `Hijri: ${hijriDate}${moonSightingConfirmed ? ' (Moon Sighting Confirmed)' : ''}`,
    `Bengali: ${bengaliDate}`,
    `---`,
    `Sehri Ends: ${formatTimeDisplay(schedule.sehriEnd, timeFormat)}`,
    `Iftar Time: ${formatTimeDisplay(schedule.iftarTime, timeFormat)}`,
    schedule.sunrise ? `Sunrise: ${formatTimeDisplay(schedule.sunrise, timeFormat)}` : '',
    schedule.taraweehTime ? `Taraweeh: ${formatTimeDisplay(schedule.taraweehTime, timeFormat)}` : '',
    `---`,
    ...PRAYER_ORDER.map((k) => {
      const p = schedule.prayers[k];
      const iq = p.iqamah ? ` | Iqamah: ${formatTimeDisplay(p.iqamah, timeFormat)}` : '';
      return `${getPrayerDisplayName(k, 'en')}: ${formatTimeDisplay(p.start, timeFormat)} – ${formatTimeDisplay(p.end, timeFormat)}${iq}`;
    }),
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${appName} — ${locationLabel}`,
          text: shareText,
        });
        return;
      } catch {
        // user canceled or unsupported
      }
    }
    await handleCopy();
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPoster = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm cream background
    ctx.fillStyle = '#F8F6F1';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Royal Emerald top banner
    ctx.fillStyle = '#0F5132';
    ctx.fillRect(0, 0, canvas.width, 290);

    // Subtle brass accent bar
    ctx.fillStyle = '#C99B3B';
    ctx.fillRect(0, 290, canvas.width, 8);

    // Header text
    ctx.fillStyle = '#E8C97E';
    ctx.font = '600 28px sans-serif';
    ctx.fillText(locationLabel.slice(0, 52), 70, 88);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText(appName.slice(0, 32), 70, 165);

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '26px monospace';
    ctx.fillText(`${timezone} · ${formatLabel} · ${sourceLabel}`, 70, 228);

    // Triple Date card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(70, 345, 940, 185);
    ctx.strokeStyle = 'rgba(25,28,27,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(70, 345, 940, 185);

    ctx.fillStyle = '#565D5A';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Gregorian: ${gregorianDate}`, 105, 400);
    ctx.fillStyle = '#0F5132';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText(`Hijri: ${hijriDate}`, 105, 452);
    ctx.fillStyle = '#191C1B';
    ctx.font = '26px sans-serif';
    ctx.fillText(`Bengali: ${bengaliDate}`, 105, 500);

    // Sehri & Iftar highlight pair
    ctx.fillStyle = '#191C1B';
    ctx.fillRect(70, 570, 455, 145);
    ctx.fillStyle = '#E8C97E';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('SEHRI ENDS', 105, 622);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 46px monospace';
    ctx.fillText(formatTimeDisplay(schedule.sehriEnd, timeFormat), 105, 684, 385);

    ctx.fillStyle = '#0F5132';
    ctx.fillRect(555, 570, 455, 145);
    ctx.fillStyle = '#E8C97E';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('IFTAR TIME', 590, 622);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 46px monospace';
    ctx.fillText(formatTimeDisplay(schedule.iftarTime, timeFormat), 590, 684, 385);

    // Prayer table
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(70, 755, 940, 450);
    ctx.strokeStyle = 'rgba(25,28,27,0.12)';
    ctx.strokeRect(70, 755, 940, 450);

    ctx.fillStyle = '#EFECE5';
    ctx.fillRect(70, 755, 940, 62);
    ctx.fillStyle = '#565D5A';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('PRAYER', 105, 794);
    ctx.fillText('START', 370, 794);
    ctx.fillText('END', 590, 794);
    ctx.fillText('IQAMAH', 810, 794);

    PRAYER_ORDER.forEach((key, idx) => {
      const y = 875 + idx * 72;
      const p = schedule.prayers[key];
      if (idx % 2 === 1) {
        ctx.fillStyle = '#F8F6F1';
        ctx.fillRect(72, y - 42, 936, 70);
      }
      ctx.fillStyle = '#191C1B';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(`${getPrayerDisplayName(key, 'en')}`, 105, y);
      ctx.font = '600 26px monospace';
      ctx.fillText(formatTimeDisplay(p.start, timeFormat), 370, y);
      ctx.fillStyle = '#565D5A';
      ctx.fillText(formatTimeDisplay(p.end, timeFormat), 590, y);
      ctx.fillStyle = '#0F5132';
      ctx.fillText(p.iqamah ? formatTimeDisplay(p.iqamah, timeFormat) : '—', 810, y);
    });

    // Footer metadata including Sunrise & Taraweeh in active format
    ctx.fillStyle = '#191C1B';
    ctx.font = '600 22px monospace';
    const extraLine = [
      schedule.sunrise ? `Sunrise: ${formatTimeDisplay(schedule.sunrise, timeFormat)}` : '',
      schedule.taraweehTime ? `Taraweeh: ${formatTimeDisplay(schedule.taraweehTime, timeFormat)}` : '',
    ]
      .filter(Boolean)
      .join('   ·   ');
    if (extraLine) {
      ctx.fillText(extraLine, 70, 1236);
    }
    ctx.fillStyle = '#565D5A';
    ctx.font = '20px sans-serif';
    ctx.fillText(
      `Bangla Adj: ${banglaAdjustment >= 0 ? '+' : ''}${banglaAdjustment}d · Hijri Adj: ${hijriAdjustment >= 0 ? '+' : ''}${hijriAdjustment}d${moonSightingConfirmed ? ' · Moon Sighting Confirmed' : ''}`,
      70,
      1270
    );
    ctx.fillText('Jamia Islamia Madinatul Uloom Kharibari — Official Ramadan Portal', 70, 1300);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ramadan-1448-${schedule.date}-${timeFormat}.png`;
    a.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share, Print, or Download Poster"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 print:static print:bg-white print:p-0"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 sm:p-8 shadow-2xl print:max-h-none print:shadow-none print:rounded-none">
        <div className="flex items-start justify-between gap-4 border-b border-[#191C1B]/10 pb-4 print:hidden">
          <div>
            <p className="text-xs text-[#565D5A]">
              Formatted in {formatLabel} · {timezone}
            </p>
            <h2 className="font-display mt-1 text-2xl font-medium text-[#191C1B]">
              Poster, PDF, Print &amp; Share
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-[#565D5A] hover:bg-[#EFECE5] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Preview Card */}
        <div className="mt-5 overflow-hidden rounded-xl border border-[#191C1B]/15 bg-[#F8F6F1]">
          <div className="bg-[#0F5132] px-6 py-5 text-white">
            <p className="text-xs text-[#E8C97E]">{locationLabel}</p>
            <h3 className="font-display mt-1 text-2xl font-medium">{appName}</h3>
            <p className="mt-1 font-mono text-xs text-white/80">
              {timezone} · {formatLabel} · {sourceLabel}
            </p>
          </div>

          <div className="space-y-4 p-6">
            <div className="grid grid-cols-1 gap-2 rounded-lg bg-white p-4 text-xs sm:grid-cols-3 border border-[#191C1B]/8">
              <div>
                <span className="text-[#565D5A]">Bengali</span>
                <p className="font-medium text-[#191C1B] mt-0.5">{bengaliDate}</p>
              </div>
              <div>
                <span className="text-[#565D5A]">Gregorian</span>
                <p className="font-medium text-[#191C1B] mt-0.5">{gregorianDate}</p>
              </div>
              <div>
                <span className="text-[#565D5A]">Hijri</span>
                <p className="font-medium text-[#0F5132] mt-0.5">{hijriDate}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-[#191C1B] p-4 text-white">
                <p className="text-xs text-[#E8C97E]">Sehri Ends</p>
                <p className="font-mono mt-1 text-2xl font-semibold tabular-nums">
                  {formatTimeDisplay(schedule.sehriEnd, timeFormat)}
                </p>
              </div>
              <div className="rounded-lg bg-[#0F5132] p-4 text-white">
                <p className="text-xs text-[#E8C97E]">Iftar Time</p>
                <p className="font-mono mt-1 text-2xl font-semibold tabular-nums">
                  {formatTimeDisplay(schedule.iftarTime, timeFormat)}
                </p>
              </div>
            </div>

            {(schedule.sunrise || schedule.taraweehTime) && (
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-lg bg-white px-4 py-2.5 text-xs text-[#565D5A] border border-[#191C1B]/8 tabular-nums">
                {schedule.sunrise && (
                  <span>
                    Sunrise:{' '}
                    <strong className="font-mono font-semibold text-[#191C1B]">
                      {formatTimeDisplay(schedule.sunrise, timeFormat)}
                    </strong>
                  </span>
                )}
                {schedule.taraweehTime && (
                  <span>
                    Taraweeh:{' '}
                    <strong className="font-mono font-semibold text-[#0F5132]">
                      {formatTimeDisplay(schedule.taraweehTime, timeFormat)}
                    </strong>
                  </span>
                )}
              </div>
            )}

            <table className="w-full rounded-lg bg-white text-left text-xs border border-[#191C1B]/8 overflow-hidden">
              <thead className="bg-[#EFECE5] text-[#565D5A]">
                <tr>
                  <th className="px-4 py-2.5">Prayer</th>
                  <th className="px-4 py-2.5 text-right">Start</th>
                  <th className="px-4 py-2.5 text-right">End</th>
                  <th className="px-4 py-2.5 text-right">Iqamah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#191C1B]/8">
                {PRAYER_ORDER.map((k) => {
                  const p = schedule.prayers[k];
                  return (
                    <tr key={k}>
                      <td className="px-4 py-2.5 font-medium text-[#191C1B]">
                        {getPrayerDisplayName(k, 'en')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatTimeDisplay(p.start, timeFormat)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#565D5A] tabular-nums">
                        {formatTimeDisplay(p.end, timeFormat)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium text-[#0F5132] tabular-nums">
                        {p.iqamah ? formatTimeDisplay(p.iqamah, timeFormat) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 print:hidden">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#0F5132]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied Text' : 'Copy Text'}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E7E4E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16603b] cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 px-3.5 py-2 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadPoster}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download Poster PNG
          </button>
        </div>
      </div>
    </div>
  );
};
