"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { clearPlans } from "@/lib/store";
import { flushDone } from "@/lib/sync";

export default function AuthButton() {
  const sb = supabase();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      setEmail(s?.user.email ?? null);
      // Any sign-out (button, expired session, another tab) removes this account's data from the browser.
      if (event === "SIGNED_OUT") clearPlans();
    });
    return () => data.subscription.unsubscribe();
  }, [sb]);
  if (!sb || email === undefined) return null;
  if (!email) return <Link href="/login" className="btn-ghost px-4 py-1.5">Sign in</Link>;
  return (
    <div className="flex items-center gap-3">
      <span className="hidden font-mono text-xs text-paper-faint sm:inline" data-testid="user-email">{email}</span>
      <button className="btn-ghost px-4 py-1.5" onClick={async () => { await flushDone(); await sb.auth.signOut(); clearPlans(); window.location.href = "/"; }}>Sign out</button>
    </div>
  );
}
