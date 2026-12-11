"use client";
/** fetch wrapper for our API: never throws, always yields a human-readable error. */
export async function callApi<T>(url: string, init: RequestInit): Promise<{ data?: T; error?: string }> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { error: "Network error. Check your connection and try again." };
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) return { error: body?.error || `Something went wrong (${res.status}). Please try again.` };
  return { data: body as T };
}
export const postJSON = <T,>(url: string, payload: unknown) =>
  callApi<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
