"use client";
import { useEffect, useRef, type ElementType, type ReactNode } from "react";

/** Fades/slides children in the first time they scroll into view. CSS does the motion (see .reveal). */
export default function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...rest }:
  { as?: ElementType; delay?: number; className?: string; children: ReactNode } & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { el.classList.add("is-in"); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { el.classList.add("is-in"); io.disconnect(); }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`reveal ${className}`} style={{ "--d": `${delay}ms` } as React.CSSProperties} {...rest}>{children}</Tag>;
}
