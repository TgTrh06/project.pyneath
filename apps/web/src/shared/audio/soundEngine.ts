export type SoundCue =
  | 'night_fall'
  | 'dawn_break'
  | 'vote_cast'
  | 'elimination'
  | 'victory'
  | 'message_ping';

interface ToneStep {
  freq: number;
  offsetSec: number;
  durationSec: number;
  type: OscillatorType;
  peakGain: number;
}

const CUE_PATTERN: Record<SoundCue, readonly ToneStep[]> = {
  night_fall: [
    { freq: 392.0, offsetSec: 0, durationSec: 0.2, type: 'sine', peakGain: 0.05 },
    { freq: 293.66, offsetSec: 0.14, durationSec: 0.26, type: 'triangle', peakGain: 0.045 },
  ],
  dawn_break: [
    { freq: 440.0, offsetSec: 0, durationSec: 0.18, type: 'sine', peakGain: 0.05 },
    { freq: 587.33, offsetSec: 0.13, durationSec: 0.26, type: 'sine', peakGain: 0.055 },
  ],
  vote_cast: [
    { freq: 523.25, offsetSec: 0, durationSec: 0.12, type: 'triangle', peakGain: 0.05 },
  ],
  elimination: [
    { freq: 261.63, offsetSec: 0, durationSec: 0.18, type: 'triangle', peakGain: 0.05 },
    { freq: 196.0, offsetSec: 0.14, durationSec: 0.24, type: 'sine', peakGain: 0.045 },
  ],
  victory: [
    { freq: 523.25, offsetSec: 0, durationSec: 0.14, type: 'sine', peakGain: 0.05 },
    { freq: 659.25, offsetSec: 0.1, durationSec: 0.15, type: 'sine', peakGain: 0.055 },
    { freq: 783.99, offsetSec: 0.2, durationSec: 0.22, type: 'sine', peakGain: 0.06 },
  ],
  message_ping: [
    { freq: 698.46, offsetSec: 0, durationSec: 0.13, type: 'sine', peakGain: 0.035 },
  ],
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
      return sharedAudioCtx;
    }
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext ?? win.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playCue(cue: SoundCue, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      Promise.resolve(ctx.resume()).catch(() => {});
    }
    const steps = CUE_PATTERN[cue];
    const baseTime = ctx.currentTime;
    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = baseTime + step.offsetSec;
      const stop = start + Math.min(step.durationSec, 0.45);
      const safePeak = Math.min(step.peakGain, 0.08);

      osc.type = step.type;
      osc.frequency.setValueAtTime(step.freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(safePeak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(stop + 0.01);
    }
  } catch {
    // Web Audio may be blocked in ungestured or headless environments.
  }
}

export function speakNarration(text: string, enabled: boolean): void {
  if (!enabled || !text.trim() || typeof window === 'undefined') return;
  try {
    if (!('speechSynthesis' in window) || !window.speechSynthesis) return;
    if (typeof window.speechSynthesis.speak !== 'function') return;
    if (typeof SpeechSynthesisUtterance === 'undefined') return;

    window.speechSynthesis.cancel?.();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'vi-VN';
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // SpeechSynthesis is optional across browsers and headless runners.
  }
}

export function stopNarration(): void {
  if (typeof window === 'undefined') return;
  try {
    if ('speechSynthesis' in window && window.speechSynthesis) {
      window.speechSynthesis.cancel?.();
    }
  } catch {
    // Ignore cleanup failures.
  }
}
