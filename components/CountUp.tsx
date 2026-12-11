"use client";
import { useEffect, useState } from "react";

/**
 * Counts from 0 to `value`. The animated digits are aria-hidden; the final value lives in a
 * screen-reader span (which also carries the test id), so assistive tech and tests never see
 * an in-between number.
 */
export default function CountUp({ value, suffix = "", ms = 1100, testId }: { value: number; suffix?: string; ms?: number; testId?: string }) {
  const [n, setN] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setN(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return (
    <>
      <span aria-hidden="true">{n}{suffix}</span>
      <span className="sr-only" data-testid={testId}>{value}{suffix}</span>
    </>
  );
}
