export type SoundKind = "done" | "approval" | "error";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** One soft sine note with a short attack and exponential release. */
function note(ac: AudioContext, freq: number, start: number, duration: number, volume: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

const PATTERNS: Record<SoundKind, Array<[freq: number, offset: number, duration: number]>> = {
  // rising major third: calm "finished"
  done: [
    [659.25, 0, 0.35],
    [880, 0.12, 0.5],
  ],
  // two quick identical notes: "needs your attention"
  approval: [
    [987.77, 0, 0.16],
    [987.77, 0.2, 0.22],
  ],
  // falling minor third, lower register
  error: [
    [392, 0, 0.3],
    [329.63, 0.16, 0.45],
  ],
};

export function playSound(kind: SoundKind, volume = 0.12) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  for (const [f, o, d] of PATTERNS[kind]) note(ac, f, t + o, d, volume);
}

/** What the interface itself answers with: a view or tab changed, a panel folded, a message went out. */
export type UiSoundKind = "switch" | "open" | "close" | "send";

/**
 * Short and quiet, far below the signals above: they confirm an action, they must not ask for attention.
 * A tick is one sine note of a few hundredths of a second; open goes up, close down, send is a quick rise.
 */
const UI_PATTERNS: Record<UiSoundKind, Array<[freq: number, offset: number, duration: number]>> = {
  switch: [[1046.5, 0, 0.06]],
  open: [
    [783.99, 0, 0.05],
    [1046.5, 0.035, 0.07],
  ],
  close: [
    [1046.5, 0, 0.05],
    [783.99, 0.035, 0.07],
  ],
  send: [
    [659.25, 0, 0.06],
    [987.77, 0.045, 0.06],
    [1318.5, 0.09, 0.12],
  ],
};

let lastUiSound = 0;

export function playUiSound(kind: UiSoundKind, volume = 0.035) {
  // One action can change several things at once (a project opens: view, tab and session): one tick for it.
  const now = performance.now();
  if (now - lastUiSound < 60) return;
  lastUiSound = now;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  for (const [f, o, d] of UI_PATTERNS[kind]) note(ac, f, t + o, d, volume);
}
