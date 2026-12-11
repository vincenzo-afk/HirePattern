"use client";
import { useEffect, useRef } from "react";

const GAP = 22;
const RADIUS = 150; // pointer glow radius (px)
const BAND = 60;    // half-width of the diagonal scan band (px)

/**
 * The hero's living pattern: the page's dot grid, where dots near the pointer light up in the brand
 * color and a slow diagonal scan passes through.
 *
 * Performance: the static grid (with its edge fade baked in) is drawn ONCE to an offscreen canvas and
 * blitted each frame; only the few cells near the pointer and along the scan band are drawn on top.
 * Runs at 30fps when the pointer is idle, pauses off-screen / in background tabs, and draws one
 * static frame when reduced motion is requested.
 */
export default function DotField({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = document.createElement("canvas");
    const bctx = base.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, cols = 0, rows = 0, raf = 0, visible = true, lastDraw = 0, lastMove = 0;
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 };

    // Edge fade (replaces a CSS mask, which cost a compositing pass every frame).
    const fade = (x: number, y: number) => {
      const dx = (x - w / 2) / (w * 0.5), dy = (y - h * 0.4) / (h * 0.55);
      return Math.max(0, Math.min(1, 1.6 - Math.hypot(dx, dy) * 1.25));
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      cols = Math.ceil(w / GAP); rows = Math.ceil(h / GAP);
      for (const c of [canvas, base]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = i * GAP + GAP / 2, y = j * GAP + GAP / 2, f = fade(x, y);
        if (f <= 0) continue;
        bctx.fillStyle = `rgba(247, 248, 248,${0.1 * f})`;
        bctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    };

    const lit = (x: number, y: number, k: number) => {
      const a = k * fade(x, y);
      if (a < 0.03) return;
      ctx.fillStyle = `rgba(94, 106, 210,${0.15 + a * 0.75})`;
      ctx.beginPath(); ctx.arc(x, y, 1 + a * 1.6, 0, Math.PI * 2); ctx.fill();
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(base, 0, 0, w, h);
      mouse.x += (mouse.tx - mouse.x) * 0.14;
      mouse.y += (mouse.ty - mouse.y) * 0.14;

      // Pointer glow: only the cells inside the radius.
      if (mouse.x > -999) {
        const i0 = Math.max(0, Math.floor((mouse.x - RADIUS) / GAP)), i1 = Math.min(cols - 1, Math.ceil((mouse.x + RADIUS) / GAP));
        const j0 = Math.max(0, Math.floor((mouse.y - RADIUS) / GAP)), j1 = Math.min(rows - 1, Math.ceil((mouse.y + RADIUS) / GAP));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = i * GAP + GAP / 2, y = j * GAP + GAP / 2;
          const k = 1 - Math.hypot(x - mouse.x, y - mouse.y) / RADIUS;
          if (k > 0) lit(x, y, k);
        }
      }
      // Diagonal scan: cells where x + y is near the wave line.
      if (!reduce) {
        const wave = ((t / 5200) % 1) * (w + h) * 1.4 - h * 0.4;
        for (let j = 0; j < rows; j++) {
          const y = j * GAP + GAP / 2;
          const xc = wave - y;
          const i0 = Math.max(0, Math.floor((xc - BAND) / GAP)), i1 = Math.min(cols - 1, Math.ceil((xc + BAND) / GAP));
          for (let i = i0; i <= i1; i++) {
            const x = i * GAP + GAP / 2;
            const k = (1 - Math.abs(x + y - wave) / BAND) * 0.55;
            if (k > 0) lit(x, y, k);
          }
        }
      }
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      const active = t - lastMove < 1200;          // pointer recently moved: full rate
      if (!active && t - lastDraw < 33) return;    // idle: ~30fps is plenty for the slow scan
      lastDraw = t;
      draw(t);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top;
      if (mouse.x < -999) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
      lastMove = performance.now();
    };
    const onLeave = () => { mouse.tx = -9999; mouse.ty = -9999; };

    resize();
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(() => { resize(); draw(performance.now()); }); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);

    if (reduce) draw(0);
    else {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(resizeRaf); ro.disconnect(); io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} />;
}
