/**
 * Web Audio synthesizer for the gentle airplane seatbelt-sign dual-tone cabin chime.
 * Zero external audio assets; safe in SSR and headless Chromium environments.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function getOrCreateLimAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export async function unlockLimAudioContext(): Promise<boolean> {
  const ctx = getOrCreateLimAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

export function getLimAudioState(): 'running' | 'suspended' | 'unavailable' {
  const ctx = getOrCreateLimAudioContext();
  if (!ctx) return 'unavailable';
  return ctx.state === 'running' ? 'running' : 'suspended';
}

function scheduleCabinBellTone(
  ctx: AudioContext,
  startAt: number,
  frequency: number,
  durationSeconds: number,
  peakGain: number
): void {
  const oscMain = ctx.createOscillator();
  const oscHarmonic = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(frequency, startAt);

  // Soft 2nd harmonic adds warm cabin-bell shimmer without harshness
  oscHarmonic.type = 'sine';
  oscHarmonic.frequency.setValueAtTime(frequency * 2, startAt);

  const harmonicGain = ctx.createGain();
  harmonicGain.gain.setValueAtTime(0.14, startAt);

  gainNode.gain.setValueAtTime(0.0001, startAt);
  gainNode.gain.linearRampToValueAtTime(peakGain, startAt + 0.018);
  gainNode.gain.exponentialRampToValueAtTime(0.0008, startAt + durationSeconds);

  oscMain.connect(gainNode);
  oscHarmonic.connect(harmonicGain);
  harmonicGain.connect(gainNode);
  gainNode.connect(ctx.destination);

  oscMain.start(startAt);
  oscHarmonic.start(startAt);
  oscMain.stop(startAt + durationSeconds + 0.03);
  oscHarmonic.stop(startAt + durationSeconds + 0.03);
}

/**
 * Plays a soft, pleasant dual-tone airplane seatbelt chime ("Ding - Dong").
 */
export async function playAirplaneSeatbeltChime(): Promise<boolean> {
  const ctx = getOrCreateLimAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  try {
    const now = ctx.currentTime + 0.02;
    // Gentle E5-G#5 / A5->E5 airplane cabin chime interval
    scheduleCabinBellTone(ctx, now, 880, 0.55, 0.22);
    scheduleCabinBellTone(ctx, now + 0.24, 659.25, 0.9, 0.2);
    return true;
  } catch {
    return false;
  }
}
