"use client";
import { useState } from "react";
import { clearAllLocal } from "@/lib/store";
import { supabase } from "@/lib/supabase";

/**
 * One click to hand the browser to the next person: removes every plan, ticked day, interview
 * report and seen-question list from this device, and signs out. Asks once before deleting.
 */
export default function ClearData() {
  const [state, setState] = useState<"idle" | "confirm" | "done">("idle");

  async function clear() {
    clearAllLocal();
    try { await supabase()?.auth.signOut(); } catch { /* offline: local data is already gone */ }
    clearAllLocal(); // the sign-out listener may write once more
    setState("done");
    setTimeout(() => { window.location.href = "/"; }, 900);
  }

  if (state === "done") return <span role="status" className="text-iris">Cleared. This browser is fresh.</span>;
  if (state === "confirm") return (
    <span className="flex items-center gap-2">
      <span className="text-paper-dim">Delete all your plans, progress and interview reports from this browser?</span>
      <button onClick={clear} className="rounded-md bg-danger/15 px-2 py-1 font-medium text-danger transition hover:bg-danger/25">Delete</button>
      <button onClick={() => setState("idle")} className="rounded-md px-2 py-1 text-paper-dim transition hover:bg-ink-3 hover:text-paper">Cancel</button>
    </span>
  );
  return <button onClick={() => setState("confirm")} className="underline-offset-4 transition hover:text-paper hover:underline">Clear my data on this device</button>;
}
