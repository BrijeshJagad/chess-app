/**
 * Web Audio API Synthesized Chess Sound Pack
 *
 * Zero external audio assets or network requests. Generates tactile wooden
 * taps, resonant captures, brass check chimes, castle double-taps, promotion
 * fanfares, game start/end cadences, low-time ticks, draw chimes, and muted
 * invalid-move thuds with subtle pitch variance and persistent mute/volume.
 */

export type SoundName =
  | 'move'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'gameStart'
  | 'gameEnd'
  | 'lowTime'
  | 'drawOffer'
  | 'invalidMove';

export type GameEndFlavor = 'win' | 'loss' | 'draw';

export interface PlaySoundOptions {
  /** Overrides subtle random pitch variance (e.g. 0.03 = +/- 3%). */
  pitchVariance?: number;
  /** Multiplier applied on top of global volume (0..1). */
  volumeScale?: number;
  /** Optional flavor for `gameEnd`. */
  endFlavor?: GameEndFlavor;
}

const STORAGE_MUTED_KEY = 'gmclub_sound_muted';
const STORAGE_VOLUME_KEY = 'gmclub_sound_volume';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function readStoredMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredVolume(): number {
  if (typeof window === 'undefined') return 0.72;
  try {
    const raw = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    if (raw === null) return 0.72;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? clamp01(parsed) : 0.72;
  } catch {
    return 0.72;
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    // Slightly decaying white noise for natural wooden click transient
    const env = 1 - i / sampleCount;
    channel[i] = (Math.random() * 2 - 1) * env;
  }
  return buffer;
}

function pitchFactor(variance: number): number {
  if (variance <= 0) return 1;
  return 1 + (Math.random() * 2 - 1) * variance;
}

export class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private volume: number;
  private listeners = new Set<(muted: boolean, volume: number) => void>();

  constructor() {
    this.muted = readStoredMuted();
    this.volume = readStoredVolume();
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* ignore autoplay block */
        });
      }
      return this.ctx;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* ignore autoplay block */
        });
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.muted, this.volume);
    }
  }

  subscribe(listener: (muted: boolean, volume: number) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  unlock(): void {
    this.ensureContext();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_MUTED_KEY, String(muted));
      } catch {
        /* ignore storage restrictions */
      }
    }
    this.notify();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(volume: number): void {
    this.volume = clamp01(volume);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_VOLUME_KEY, String(this.volume));
      } catch {
        /* ignore storage restrictions */
      }
    }
    this.notify();
  }

  /** Plays a short synthesized wooden tap (building block for move/castle/capture). */
  private scheduleWoodTap(
    ctx: AudioContext,
    startTime: number,
    gainLevel: number,
    freqStart: number,
    freqEnd: number,
    filterFreq: number,
    durationSec: number
  ): void {
    // 1. Hollow woody body resonance
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + durationSec);

    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);

    // 2. Bandpass-filtered click transient
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.032);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(2.6, startTime);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainLevel * 0.72, startTime);
    nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(startTime);
    noise.stop(startTime + 0.035);
  }

  /** Plays a clean bell/marimba tone envelope. */
  private scheduleTone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    gainLevel: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    endFreq?: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }

  play(name: SoundName, options: PlaySoundOptions = {}): void {
    if (this.muted || this.volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.002;
    const v = clamp01(options.volumeScale ?? 1) * this.volume;
    const p = pitchFactor(options.pitchVariance ?? 0.035);

    switch (name) {
      case 'move': {
        this.scheduleWoodTap(ctx, now, v * 0.42, 235 * p, 92 * p, 1280 * p, 0.075);
        break;
      }

      case 'capture': {
        this.scheduleWoodTap(ctx, now, v * 0.34, 340 * p, 140 * p, 2100 * p, 0.055);
        this.scheduleWoodTap(ctx, now + 0.038, v * 0.56, 195 * p, 72 * p, 980 * p, 0.105);
        break;
      }

      case 'check': {
        this.scheduleWoodTap(ctx, now, v * 0.38, 250 * p, 96 * p, 1450 * p, 0.072);
        this.scheduleTone(ctx, now + 0.018, 660 * p, v * 0.22, 0.19, 'triangle');
        this.scheduleTone(ctx, now + 0.018, 990 * p, v * 0.13, 0.26, 'sine');
        break;
      }

      case 'castle': {
        this.scheduleWoodTap(ctx, now, v * 0.40, 218 * p, 86 * p, 1180 * p, 0.078);
        this.scheduleWoodTap(ctx, now + 0.115, v * 0.36, 268 * p, 102 * p, 1420 * p, 0.07);
        break;
      }

      case 'promote': {
        this.scheduleWoodTap(ctx, now, v * 0.34, 240 * p, 95 * p, 1300 * p, 0.068);
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          this.scheduleTone(ctx, now + 0.03 + idx * 0.058, freq * p, v * 0.19, 0.28, 'triangle');
        });
        break;
      }

      case 'gameStart': {
        this.scheduleTone(ctx, now, 392.0 * p, v * 0.22, 0.34, 'triangle');
        this.scheduleTone(ctx, now + 0.085, 587.33 * p, v * 0.24, 0.42, 'triangle');
        this.scheduleTone(ctx, now + 0.085, 783.99 * p, v * 0.10, 0.46, 'sine');
        break;
      }

      case 'gameEnd': {
        const flavor = options.endFlavor ?? 'draw';
        if (flavor === 'win') {
          const chord = [440, 554.37, 659.25, 880];
          chord.forEach((freq, i) => {
            this.scheduleTone(ctx, now + i * 0.075, freq * p, v * 0.20, 0.45, 'triangle');
          });
        } else if (flavor === 'loss') {
          const descend = [392, 349.23, 311.13, 261.63];
          descend.forEach((freq, i) => {
            this.scheduleTone(ctx, now + i * 0.095, freq * p, v * 0.19, 0.42, 'sine');
          });
        } else {
          this.scheduleTone(ctx, now, 440 * p, v * 0.18, 0.36, 'triangle');
          this.scheduleTone(ctx, now + 0.11, 440 * p, v * 0.16, 0.44, 'sine');
          this.scheduleTone(ctx, now + 0.11, 659.25 * p, v * 0.10, 0.44, 'sine');
        }
        break;
      }

      case 'lowTime': {
        this.scheduleWoodTap(ctx, now, v * 0.28, 720 * p, 420 * p, 2600 * p, 0.038);
        this.scheduleTone(ctx, now, 880 * p, v * 0.14, 0.095, 'sine');
        break;
      }

      case 'drawOffer': {
        this.scheduleTone(ctx, now, 523.25 * p, v * 0.16, 0.22, 'sine');
        this.scheduleTone(ctx, now + 0.115, 659.25 * p, v * 0.18, 0.32, 'sine');
        break;
      }

      case 'invalidMove': {
        this.scheduleTone(ctx, now, 165 * p, v * 0.22, 0.11, 'sawtooth', 105 * p);
        this.scheduleTone(ctx, now + 0.045, 130 * p, v * 0.16, 0.12, 'triangle', 88 * p);
        break;
      }
    }
  }

  /** Selects the highest-priority move sound from move flags. */
  playMove(flags: {
    isCapture?: boolean;
    isCheck?: boolean;
    isCastle?: boolean;
    isPromotion?: boolean;
  }): void {
    if (flags.isPromotion) {
      this.play('promote');
    } else if (flags.isCheck) {
      this.play('check');
    } else if (flags.isCastle) {
      this.play('castle');
    } else if (flags.isCapture) {
      this.play('capture');
    } else {
      this.play('move');
    }
  }
}

export const soundEngine = new ChessSoundEngine();

export function playSound(name: SoundName, options?: PlaySoundOptions): void {
  soundEngine.play(name, options);
}

export function playMoveSound(flags: {
  isCapture?: boolean;
  isCheck?: boolean;
  isCastle?: boolean;
  isPromotion?: boolean;
}): void {
  soundEngine.playMove(flags);
}

export function isSoundMuted(): boolean {
  return soundEngine.isMuted();
}

export function setSoundMuted(muted: boolean): void {
  soundEngine.setMuted(muted);
}

export function toggleSoundMuted(): boolean {
  return soundEngine.toggleMuted();
}

export function getSoundVolume(): number {
  return soundEngine.getVolume();
}

export function setSoundVolume(volume: number): void {
  soundEngine.setVolume(volume);
}

export function unlockSoundAudio(): void {
  soundEngine.unlock();
}
