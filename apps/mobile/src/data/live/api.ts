import { SERVER } from "./on";

// JSON calls to WayTara's own server (apps/charge, /api/c/...). The browser keeps the sign-in, so nothing secret is handled here.

export interface Answer<T> {
  ok: boolean;
  status: number;
  data: T & { error?: string; signedOut?: boolean };
}

export async function call<T = Record<string, unknown>>(path: string, body?: unknown, method?: "DELETE"): Promise<Answer<T>> {
  // on WayTara's own Supabase the same questions are answered from there (loaded only in that build)
  if (SERVER) return (await import("../server/answer")).answer(path, body, method) as Promise<Answer<T>>;
  try {
    const res = await fetch(`/api/c/${path}`, {
      cache: "no-store",
      method: method ?? (body === undefined ? "GET" : "POST"),
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = (await res.json().catch(() => ({}))) as Answer<T>["data"];
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "WayTara cannot be reached. Check your internet and try again." } as Answer<T>["data"] };
  }
}

export const errorOf = (r: Answer<unknown>, text = "That did not work. Please try again.") => r.data.error ?? text;
