import Link from "next/link";
import AuthButton from "./AuthButton";
import NavLinks from "./NavLinks";

export default function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-ink/95">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 text-sm sm:px-6">
        <Link href="/" className="order-1 flex items-center gap-2 font-semibold tracking-tight">
          <Logo />
          <span>Hire<span className="text-iris">Pattern</span></span>
        </Link>
        {/* Phones: logo + account on row one, links on row two. Wider: one row. */}
        <div className="order-2 ml-auto flex sm:order-3"><AuthButton /></div>
        <div className="order-3 w-full sm:order-2 sm:w-auto"><NavLinks /></div>
      </nav>
    </header>
  );
}

/** A 3x3 dot grid with a lit diagonal: the "pattern" you reverse-engineer. */
function Logo() {
  const lit = new Set([0, 4, 8]);
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={3 + (i % 3) * 7} cy={3 + Math.floor(i / 3) * 7} r={2.2} fill={lit.has(i) ? "#5E6AD2" : "#2E2F33"} />
      ))}
    </svg>
  );
}
