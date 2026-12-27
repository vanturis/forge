import { useEffect, useRef, type RefObject } from "react";
import { useStill } from "@/lib/design";
import { cn } from "@/lib/utils";
import { FIRE_PX, FIRE_ROWS, VoiceFire, voiceFuel } from "./voice-fire";

const FRAME_MS = 1000 / 24;

/**
 * Burns along the upper edge of the composer while dictation listens: it catches in the middle, the flames follow
 * the voice, and it burns out once the microphone is off. Lies behind the text; costs nothing while it is out.
 */
export function DictationFire({ on, voice }: { on: boolean; voice: RefObject<AnalyserNode | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fire = useRef<VoiceFire | null>(null);
  const still = useStill();
  useEffect(() => {
    const el = canvas.current;
    if (!el || (!on && !fire.current) || still) return;
    const ctx = el.getContext?.("2d");
    if (!ctx) return;
    let frame = 0;
    let drawn = 0;
    let spectrum: Uint8Array<ArrayBuffer> | null = null;
    const step = (now: number) => {
      if (now - drawn >= FRAME_MS) {
        drawn = now;
        const cols = Math.max(1, Math.round(el.clientWidth / FIRE_PX));
        if (fire.current?.cols !== cols) {
          fire.current = new VoiceFire(cols);
          el.width = cols;
          el.height = FIRE_ROWS;
        }
        const mic = voice.current;
        if (mic) {
          if (spectrum?.length !== mic.frequencyBinCount) spectrum = new Uint8Array(mic.frequencyBinCount);
          mic.getByteFrequencyData(spectrum);
        }
        fire.current.step(on ? voiceFuel(mic ? spectrum : null, cols) : null);
        fire.current.draw(ctx);
        if (!on && !fire.current.burning) {
          ctx.clearRect(0, 0, el.width, el.height);
          fire.current = null;
          return;
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [on, voice, still]);
  return (
    <>
      <canvas
        ref={canvas}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -z-10 w-full [image-rendering:pixelated]"
        style={{ top: -FIRE_ROWS * FIRE_PX, height: FIRE_ROWS * FIRE_PX }}
      />
      {/* Its light falls into the field. */}
      <span aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-linear-to-b from-accent/14 to-transparent to-70% transition-opacity duration-400", !on && "opacity-0")} />
    </>
  );
}
