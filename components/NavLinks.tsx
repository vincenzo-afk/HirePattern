"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/analyze", label: "Analyze resume" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/mock", label: "Mock questions" },
  { href: "/interview", label: "AI interview" },
];

export default function NavLinks() {
  const path = usePathname();
  return (
    <div className="-mx-1 flex items-center gap-x-5 overflow-x-auto whitespace-nowrap px-1 [scrollbar-width:none]">
      {LINKS.map((l) => {
        const active = path === l.href;
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={`transition ${active ? "text-paper" : "text-paper-faint hover:text-paper"}`}>
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}
