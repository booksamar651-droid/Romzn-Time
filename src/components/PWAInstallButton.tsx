import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'solid' | 'outline' | 'hero';
  appName?: string;
  enabled?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'outline',
  appName = 'Ramadan 1448 - Jamia Islamia',
  enabled = true,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (!enabled || isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'solid'
      ? 'inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-medium text-white hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'hero'
        ? 'inline-flex items-center gap-2 rounded-lg border border-white/35 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center gap-2 rounded-lg border border-[#191C1B]/20 bg-white px-4 py-2 text-sm font-medium text-[#191C1B] hover:bg-[#EFECE5] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={baseClass}>
        <Download className="h-4 w-4" aria-hidden="true" />
        Install App
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Install ${appName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#191C1B]/65 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#191C1B]/12 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132]">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#191C1B]">
                    Install {appName}
                  </h3>
                  <p className="text-xs text-[#565D5A]">Add to your home screen for standalone access</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close installation guide"
                className="rounded-md p-1 text-[#565D5A] hover:bg-[#EFECE5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#565D5A]">
              {isIOS ? (
                <div className="rounded-xl bg-[#F8F6F1] p-4">
                  <p className="font-semibold text-[#191C1B]">iPhone / iPad (Safari)</p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 leading-relaxed">
                    <li>
                      Tap the <strong className="text-[#191C1B]">Share</strong> button at the bottom of Safari.
                    </li>
                    <li>
                      Scroll down and choose <strong className="text-[#191C1B]">Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong className="text-[#191C1B]">Add</strong> to launch in full-screen standalone mode.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-xl bg-[#F8F6F1] p-4">
                  <p className="font-semibold text-[#191C1B]">Android Chrome / Edge</p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 leading-relaxed">
                    <li>
                      Open this portal directly over <strong className="text-[#191C1B]">HTTPS</strong> in Chrome or Edge.
                    </li>
                    <li>
                      Tap the <strong className="text-[#191C1B]">three-dot menu (⋮)</strong> in the top-right corner.
                    </li>
                    <li>
                      Select <strong className="text-[#191C1B]">Install app</strong> or{' '}
                      <strong className="text-[#191C1B]">Add to Home screen</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="rounded-xl bg-[#F8F6F1] p-4">
                <p className="font-semibold text-[#191C1B]">Desktop Chrome / Edge / Firefox</p>
                <p className="mt-1.5 leading-relaxed">
                  Look for the install icon inside your browser&apos;s address bar. In Firefox on Android, tap the menu and choose <strong className="text-[#191C1B]">Install</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full rounded-lg bg-[#0F5132] py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
