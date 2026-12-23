"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "../locale";
import { smithy } from "./smithy-scene";
import { useStill } from "./still";

/** The living pixel smithy (smithy-scene.ts): a moving picture, nothing to read or press. */
export function Smithy() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  useEffect(() => (canvas.current ? smithy(canvas.current, still) : undefined), [still]);
  return (
    <div className="smithy">
      <canvas ref={canvas} role="img" aria-label={useI18n().t.landing.smithy} />
    </div>
  );
}
