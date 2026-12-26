import { useEffect, useRef, useState } from "react";

/** The scroll area an element lies in. */
export function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}

/** Whether the element has come near the visible part of its scroll area; stays true from then on. */
export function useNearView<T extends HTMLElement>(margin = 1200, known = false) {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(known || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && setNear(true), { root: scrollParent(el), rootMargin: `${margin}px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);
  return { ref, near };
}
