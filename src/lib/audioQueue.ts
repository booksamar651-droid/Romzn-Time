import { LANGUAGE_META, type GeminiVoiceName, type VoiceLanguage } from '../types';

export interface AudioQueueItem {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'url' | 'tts' | 'speech' | 'adhan-tone';
  url?: string;
  text?: string;
  lang?: VoiceLanguage;
  voice?: GeminiVoiceName;
  useGeminiTts?: boolean;
}

export interface AudioQueueSnapshot {
  unlocked: boolean;
  enabled: boolean;
  current: AudioQueueItem | null;
  queue: AudioQueueItem[];
  volume: number;
  lastError: string | null;
}

type Listener = (snapshot: AudioQueueSnapshot) => void;

const PREF_KEY = 'noor_voice_alerts_enabled';

class AudioQueueManager {
  private listeners = new Set<Listener>();
  private audioCtx: AudioContext | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeOscNodes: OscillatorNode[] = [];
  private current: AudioQueueItem | null = null;
  private queue: AudioQueueItem[] = [];
  private processing = false;
  private unlocked = false;
  private enabled = false;
  private volume = 0.9;
  private lastError: string | null = null;
  private cancelCurrentFn: (() => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.enabled = window.localStorage.getItem(PREF_KEY) === 'true';
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): AudioQueueSnapshot {
    return {
      unlocked: this.unlocked,
      enabled: this.enabled,
      current: this.current,
      queue: [...this.queue],
      volume: this.volume,
      lastError: this.lastError,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  setVolume(val: number): void {
    const clamped = Math.max(0, Math.min(1, val));
    this.volume = clamped;
    if (this.activeAudio) {
      this.activeAudio.volume = clamped;
    }
    this.emit();
  }

  async enableAndUnlock(): Promise<boolean> {
    this.enabled = true;
    this.lastError = null;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREF_KEY, 'true');
    }
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtxCtor();
        }
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume();
        }
        // Play a tiny inaudible buffer to satisfy browser autoplay gesture lock
        const buf = this.audioCtx.createBuffer(1, 1, 22050);
        const src = this.audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(this.audioCtx.destination);
        src.start(0);
      }
      this.unlocked = true;
      this.emit();
      return true;
    } catch (err) {
      this.lastError = (err as Error).message || 'Could not unlock browser audio.';
      this.unlocked = false;
      this.emit();
      return false;
    }
  }

  disable(): void {
    this.enabled = false;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREF_KEY, 'false');
    }
    this.stopAll();
    this.emit();
  }

  enqueue(items: AudioQueueItem | AudioQueueItem[], forceUnlock = false): void {
    if (forceUnlock && !this.unlocked) {
      void this.enableAndUnlock();
    }
    const list = Array.isArray(items) ? items : [items];
    if (list.length === 0) return;
    this.lastError = null;
    this.queue.push(...list);
    this.emit();
    if (!this.processing) {
      void this.processNext();
    }
  }

  skip(): void {
    if (this.cancelCurrentFn) {
      this.cancelCurrentFn();
    }
  }

  stopAll(): void {
    this.queue = [];
    if (this.cancelCurrentFn) {
      this.cancelCurrentFn();
    }
    this.current = null;
    this.emit();
  }

  private async processNext(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.current = next;
      this.emit();
      try {
        await this.playSingle(next);
      } catch (err) {
        const msg = (err as Error).message || 'Audio playback blocked or failed.';
        this.lastError = msg;
        this.emit();
      }
      // Subtle 350ms respectful pause between queued announcements and Adhan
      if (this.queue.length > 0) {
        await this.delay(350);
      }
    }

    this.current = null;
    this.processing = false;
    this.cancelCurrentFn = null;
    this.emit();
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.cancelCurrentFn = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  private async playSingle(item: AudioQueueItem): Promise<void> {
    if (item.kind === 'url' && item.url) {
      await this.playAudioUrl(item.url);
      return;
    }

    if (item.kind === 'adhan-tone') {
      await this.playSanctuaryTone();
      return;
    }

    if (item.kind === 'tts' && item.text) {
      if (item.useGeminiTts !== false) {
        try {
          const res = await fetch('/api/tts/synthesize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: item.text,
              lang: item.lang || 'bn',
              voice: item.voice || 'Charon',
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { url?: string };
            if (data.url) {
              await this.playAudioUrl(data.url);
              return;
            }
          }
        } catch {
          // Fall through cleanly to browser SpeechSynthesis
        }
      }
      await this.playBrowserSpeech(item.text, item.lang || 'bn');
      return;
    }

    if (item.kind === 'speech' && item.text) {
      await this.playBrowserSpeech(item.text, item.lang || 'bn');
    }
  }

  private playAudioUrl(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = new Audio(url);
      audio.volume = this.volume;
      audio.preload = 'auto';
      this.activeAudio = audio;

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        this.cancelCurrentFn = null;
      };

      this.cancelCurrentFn = () => {
        audio.pause();
        audio.currentTime = 0;
        cleanup();
        resolve();
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Audio file failed to play.'));
      };

      audio.play().catch((err) => {
        cleanup();
        this.unlocked = false;
        this.emit();
        reject(
          new Error(
            (err as Error)?.name === 'NotAllowedError'
              ? 'Browser blocked autoplay. Click "Enable Voice Alerts" to unlock audio.'
              : 'Unable to play audio stream.'
          )
        );
      });
    });
  }

  private playBrowserSpeech(text: string, lang: VoiceLanguage): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const bcp47 = LANGUAGE_META[lang].bcp47;
        utter.lang = bcp47;
        utter.volume = this.volume;
        utter.rate = 0.94;

        const voices = window.speechSynthesis.getVoices();
        const matched =
          voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(lang));
        if (matched) {
          utter.voice = matched;
        }

        const cleanup = () => {
          utter.onend = null;
          utter.onerror = null;
          this.cancelCurrentFn = null;
        };

        this.cancelCurrentFn = () => {
          window.speechSynthesis.cancel();
          cleanup();
          resolve();
        };

        utter.onend = () => {
          cleanup();
          resolve();
        };
        utter.onerror = () => {
          cleanup();
          resolve();
        };

        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  private playSanctuaryTone(): Promise<void> {
    return new Promise((resolve) => {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtxCtor) {
          resolve();
          return;
        }
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtxCtor();
        }
        const ctx = this.audioCtx;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }

        // Calm Hijaz-inspired brass chime cue indicating Maghrib Adhan time when no MP3 is uploaded yet
        const notes = [293.66, 311.13, 369.99, 392.0, 440.0];
        const now = ctx.currentTime;
        const created: OscillatorNode[] = [];

        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.65);

          gain.gain.setValueAtTime(0.0001, now + idx * 0.65);
          gain.gain.exponentialRampToValueAtTime(Math.max(0.01, this.volume * 0.14), now + idx * 0.65 + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.65 + 1.3);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.65);
          osc.stop(now + idx * 0.65 + 1.35);
          created.push(osc);
        });

        this.activeOscNodes = created;
        const timer = setTimeout(() => {
          this.activeOscNodes = [];
          this.cancelCurrentFn = null;
          resolve();
        }, 4800);

        this.cancelCurrentFn = () => {
          clearTimeout(timer);
          for (const node of this.activeOscNodes) {
            try {
              node.stop();
            } catch {
              // already stopped
            }
          }
          this.activeOscNodes = [];
          this.cancelCurrentFn = null;
          resolve();
        };
      } catch {
        resolve();
      }
    });
  }
}

export const audioQueue = new AudioQueueManager();
