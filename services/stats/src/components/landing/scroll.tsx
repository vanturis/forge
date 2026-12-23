"use client";

import type { PointerEvent, ReactNode } from "react";
import { motion } from "motion/react";
import { useStill } from "./still";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Words that rise out of a blur one after the other, for the title. */
export function RisingWords({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <>
      {text.split(" ").map((word, i) => (
        <span key={i} className="rise-word" style={{ animationDelay: `${delay + i * 90}ms` }}>
          {word}{" "}
        </span>
      ))}
    </>
  );
}

/** Fades and lifts its content in once, when it comes into view. */
export function Appear({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const still = useStill();
  return (
    <motion.div
      className={className}
      data-appear
      initial={still ? false : { opacity: 0, y: 28, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** A card with a soft light that follows the pointer. */
export function LitCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const move = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - box.top}px`);
  };
  return (
    <article className={`lit ${className}`} onPointerMove={move}>
      {children}
    </article>
  );
}
