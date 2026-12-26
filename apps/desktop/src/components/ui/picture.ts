import { play, type Scene } from "@scenes/pixel-stage";

/** A pixel picture on its canvas, drawn once. */
export interface Picture {
  /** lets it move while it is on screen; `still`: it only follows its size. Returns the pause. */
  play(still: boolean): () => void;
  /** draws it anew if its place has another width by now */
  fit(): void;
}

export function picture(canvas: HTMLCanvasElement, scene: Scene): Picture {
  return {
    play: (still) => play(canvas, scene, still),
    fit: () => {
      const width = canvas.width;
      scene.size();
      if (canvas.width !== width) scene.draw();
    },
  };
}
