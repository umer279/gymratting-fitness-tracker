/** Rest between sets: one length per exercise, remembered on the device. */
const KEY = 'gymratting_rest_seconds';
export const DEFAULT_REST = 120;
export const MIN_REST = 15;
export const MAX_REST = 600;

const readAll = (): Record<string, number> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

export const clampRest = (s: number) => Math.min(MAX_REST, Math.max(MIN_REST, Math.round(s)));

export const getRest = (exerciseId: string) => {
  const v = Number(readAll()[exerciseId]);
  return v > 0 ? clampRest(v) : DEFAULT_REST;
};

export const setRest = (exerciseId: string, seconds: number) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [exerciseId]: clampRest(seconds) }));
  } catch { /* storage full or blocked: keep the default */ }
};

/* ---------- End-of-rest signal ---------- */

let audio: AudioContext | null = null;

/** Call from a tap: browsers only allow sound from an AudioContext a gesture has started. */
export const unlockSound = () => {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* no sound */ }
};

export const signalRestOver = () => {
  try { navigator.vibrate?.([250, 120, 250]); } catch { /* not supported */ }
  if (!audio) return;
  try {
    [0, 0.25].forEach(offset => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.frequency.value = 880;
      const t0 = audio!.currentTime + offset;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  } catch { /* no sound */ }
};
