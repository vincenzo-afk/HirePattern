"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;
/** Browser client (publishable key; row-level security protects data). Null when Supabase isn't configured. */
export function supabase(): SupabaseClient | null {
  if (!url || !key) return null;
  return (client ??= createClient(url, key));
}
export const supabaseEnabled = () => Boolean(url && key);
