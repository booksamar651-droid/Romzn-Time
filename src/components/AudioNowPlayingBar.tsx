import React from 'react';
import { SkipForward, Square, Volume2, VolumeX, AlertCircle } from 'lucide-react';
import type { AudioQueueSnapshot } from '../lib/audioQueue';

interface AudioNowPlayingBarProps {
  snapshot: AudioQueueSnapshot;
  onSkip: () => void;
  onStop: () => void;
  onVolumeChange: (val: number) => void;
  onUnlock: () => void;
}

export const AudioNowPlayingBar: React.FC<AudioNowPlayingBarProps> = ({
  snapshot,
  onSkip,
  onStop,
  onVolumeChange,
  onUnlock,
}) => {
  if (!snapshot.current && snapshot.queue.length === 0 && !snapshot.lastError) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Audio playback queue"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-[#191C1B]/15 bg-[#191C1B] px-4 py-3 text-[#F8F6F1] shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {snapshot.current ? (
            <>
              <div className="flex items-center gap-2 text-xs text-[#D9B878]">
                <span className="truncate font-medium">Now Playing</span>
                {snapshot.queue.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {snapshot.queue.length} queued next
                    </span>
                  </>
                )}
              </div>
              <p className="truncate text-sm font-medium text-white">{snapshot.current.title}</p>
              {snapshot.current.subtitle && (
                <p className="truncate text-xs text-[#F8F6F1]/70">{snapshot.current.subtitle}</p>
              )}
            </>
          ) : snapshot.lastError ? (
            <div className="flex items-center gap-2 text-sm text-[#F3D29A]">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{snapshot.lastError}</span>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!snapshot.current && snapshot.lastError && (
            <button
              type="button"
              onClick={onUnlock}
              className="rounded-lg bg-[#0F5132] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#146c43] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enable Audio
            </button>
          )}

          {snapshot.current && (
            <>
              <div className="hidden sm:flex items-center gap-1.5 pr-2">
                {snapshot.volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-[#F8F6F1]/70" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#F8F6F1]/70" aria-hidden="true" />
                )}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={snapshot.volume}
                  aria-label="Playback volume"
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="h-1.5 w-20 accent-[#D9B878] cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Skip current audio"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Skip</span>
              </button>
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop playback queue"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
