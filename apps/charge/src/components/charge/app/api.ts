"use client";

// JSON calls from the driver app to its own /api/c/* routes.
export async function call<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
  method?: "POST" | "DELETE",
): Promise<{ ok: boolean; status: number; data: T & { error?: string; signedOut?: boolean } }> {
  try {
    const res = await fetch(
      path,
      method === "DELETE"
        ? { method: "DELETE", cache: "no-store" }
        : body === undefined
          ? { cache: "no-store" }
          : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" },
    );
    const data = (await res.json().catch(() => ({}))) as T & { error?: string; signedOut?: boolean };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach WayTara. Check your connection and try again." } as T & { error?: string } };
  }
}

/** Remember a site the driver opened (newest first, up to 4), so the home screen lists its chargers next time. */
export function rememberSite(siteId: string) {
  const now = document.cookie.match(/(?:^|; )wt_recent_sites=([^;]*)/)?.[1] ?? "";
  const ids = [siteId, ...decodeURIComponent(now).split(".").filter((x) => x && x !== siteId)].slice(0, 4);
  document.cookie = `wt_recent_sites=${encodeURIComponent(ids.join("."))}; path=/; max-age=${180 * 24 * 3600}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}
