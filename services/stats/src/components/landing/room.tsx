"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { room, type Room } from "./rooms-scene";
import { useStill } from "./still";

/** A room of the smithy as a moving picture; decoration, so nothing for screen readers. */
export function RoomPicture({ name }: { name: Room }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  useEffect(() => (canvas.current ? room(canvas.current, name, still) : undefined), [name, still]);
  return (
    <div className="smithy" aria-hidden>
      <canvas ref={canvas} />
    </div>
  );
}

/** The head of every page but the start page: its title in the dark part of a room. */
export function PageHead({ room: name, children }: { room: Room; children: ReactNode }) {
  return (
    <header className="page-head">
      <RoomPicture name={name} />
      <div className="container page-head-text">{children}</div>
    </header>
  );
}
