import { play, type Scene } from "@scenes/pixel-stage";

/** A pixel picture on its canvas, drawn once. */
export interface Picture {
  /** lets it move while it is on screen; `still`: it only follows its size. Returns the pause. */
  play(still: boolean): () => void;
  /** draws it anew if its place has another width by now */
  fit(): void;
  /** for a picture that stands still: goes straight to what it shows now */
  settle(): void;
}

export function picture(canvas: HTMLCanvasElement, scene: Scene): Picture {
  return {
    play: (still) => play(canvas, scene, still),
    fit: () => {
      const width = canvas.width;
      scene.size();
      if (canvas.width !== width) scene.draw();
    },
    settle: () => {
      for (let i = 0; i < 80; i++) scene.step(0.1);
      scene.draw();
    },
  };
}
