// Seeds Supabase: company patterns + a confirmed demo account with a ready-made plan.
// Usage: node --env-file=.env scripts/seed.mjs [--reset-password]   (needs supabase/schema.sql applied first)
// Env: DEMO_PASSWORD (required, 12+ chars), optional DEMO_EMAIL, APP_URL (a running HirePattern used to generate the demo plan).
// An existing demo user's password is only changed when --reset-password is passed.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY"); process.exit(1); }
const admin = createClient(url, secret, { auth: { persistSession: false } });

const email = process.env.DEMO_EMAIL || "judge@hirepattern.com";
const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 12) {
  console.error("Set DEMO_PASSWORD (12+ characters) in .env. There is deliberately no default: a known password on a public repo lets anyone into the demo account.");
  process.exit(1);
}
const resetPassword = process.argv.includes("--reset-password");
const appUrl = process.env.APP_URL || "http://localhost:3000";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const companies = [...read("company_patterns.json"), ...read("companies_extra.json")];
const { error: cErr } = await admin.from("company_data").upsert(
  companies.map((c) => ({ slug: c.slug, name: c.name, role: c.role, pattern: c, updated_at: new Date().toISOString() })),
);
if (cErr) { console.error("company_data:", cErr.message, "\nDid you run supabase/schema.sql?"); process.exit(1); }
console.log(`company_data: ${companies.length} companies upserted`);

// Create (or find) the demo user, confirmed so no email is needed.
let userId;
const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  userId = data?.users.find((u) => u.email === email)?.id;
  if (!userId) { console.error("demo user:", created.error.message); process.exit(1); }
  if (resetPassword) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) { console.error("password reset:", error.message); process.exit(1); }
    console.log(`demo user exists: ${email} (password reset)`);
  } else {
    console.log(`demo user exists: ${email} (password unchanged; pass --reset-password to change it)`);
  }
} else {
  userId = created.data.user.id;
  console.log(`demo user created: ${email}`);
}

const resume = readFileSync(new URL("../lib/demo.ts", import.meta.url), "utf8").split("`")[1];
try {
  const res = await fetch(`${appUrl}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company: "zoho", resume }) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const analysis = await res.json();
  const { error } = await admin.from("study_plans").upsert({ user_id: userId, company_slug: "zoho", analysis, done: { 1: true, 2: true, 3: true } });
  if (error) throw new Error(error.message);
  console.log(`demo plan saved (engine: ${analysis.engine})`);
} catch (e) {
  console.warn(`demo plan skipped (${e.message}); start the app and set APP_URL to include one.`);
}
