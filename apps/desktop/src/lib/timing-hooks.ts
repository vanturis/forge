import { useEffect, useRef, useState } from "react";

/** The value once it stopped changing for `ms`; for inputs that trigger requests on every keystroke. */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** The value at most every `ms` (with a trailing update); `ms <= 0` passes it through unchanged. */
export function useThrottledValue<T>(value: T, ms: number): T {
  const [shown, setShown] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const show = () => {
      last.current = Date.now();
      setShown(value);
    };
    const wait = ms <= 0 ? 0 : last.current + ms - Date.now();
    if (wait <= 0) return show();
    const t = setTimeout(show, wait);
    return () => clearTimeout(t);
  }, [value, ms]);
  return ms <= 0 ? value : shown;
}

/**
 * Keeps something mounted for its exit animation: `mounted` stays true for `ms` after `show` went
 * false, and `leaving` says that this time runs (the element then carries its exit class).
 */
export function useExitPresence(show: boolean, ms: number): { mounted: boolean; leaving: boolean } {
  const [mounted, setMounted] = useState(show);
  useEffect(() => {
    if (show) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(t);
  }, [show, ms]);
  return { mounted: show || mounted, leaving: !show && mounted };
}
