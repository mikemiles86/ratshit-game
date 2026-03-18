export type UiSound = "roll" | "keep" | "bank" | "error" | "turn";

let ctx: AudioContext | null = null;

const getCtx = (): AudioContext | null => {
  if (typeof window === "undefined") {
    return null;
  }

  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }

    ctx = new AudioCtx();
  }

  return ctx;
};

const config: Record<UiSound, { freq: number; len: number; gain: number }> = {
  roll: { freq: 420, len: 0.06, gain: 0.045 },
  keep: { freq: 560, len: 0.05, gain: 0.04 },
  bank: { freq: 720, len: 0.08, gain: 0.05 },
  error: { freq: 180, len: 0.12, gain: 0.05 },
  turn: { freq: 500, len: 0.04, gain: 0.03 },
};

export const playUiSound = (sound: UiSound, muted: boolean) => {
  if (muted) {
    return;
  }

  const audioCtx = getCtx();
  if (!audioCtx) {
    return;
  }

  const { freq, len, gain } = config[sound];
  const now = audioCtx.currentTime;

  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();

  osc.type = sound === "error" ? "sawtooth" : "triangle";
  osc.frequency.setValueAtTime(freq, now);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + len);

  osc.connect(g);
  g.connect(audioCtx.destination);

  osc.start(now);
  osc.stop(now + len + 0.01);
};
