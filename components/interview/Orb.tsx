"use client";
import { forwardRef } from "react";

export type OrbState = "idle" | "speaking" | "listening" | "thinking";

const N = 7;
const DOTS = Array.from({ length: N * N }, (_, i) => {
  const x = i % N, y = Math.floor(i / N);
  const d = Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2);
  return { x, y, d, diag: x === y || x + y === N - 1 };
});

/**
 * The AI interviewer: the HirePattern dot grid, alive. Ripples out while speaking, breathes with your
 * voice while listening (the parent writes --level on the element directly: no React re-render per
 * frame), and sweeps while thinking. Pure CSS animation on 49 SVG circles.
 */
const Orb = forwardRef<HTMLDivElement, { state: OrbState; className?: string }>(function Orb({ state, className = "" }, ref) {
  return (
    <div ref={ref} data-state={state} className={`orb ${className}`} style={{ "--level": 0 } as React.CSSProperties}>
      <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
        {DOTS.map((p, i) => (
          <circle key={i} cx={10 + p.x * 20} cy={10 + p.y * 20} r={4.2}
            className={p.diag ? "orb-dot orb-diag" : "orb-dot"}
            style={{ "--dd": `${p.d * 110}ms`, "--dx": p.x, "--dy": p.y } as React.CSSProperties} />
        ))}
      </svg>
    </div>
  );
});
export default Orb;
