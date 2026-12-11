/** A browser's push subscription as the page sends it (PushSubscription.toJSON()), checked. */
export interface PushBody {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function readPushBody(b: unknown): PushBody | null {
  const o = (b ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof o.endpoint === "string" ? o.endpoint : "";
  const p256dh = typeof o.keys?.p256dh === "string" ? o.keys.p256dh : "";
  const auth = typeof o.keys?.auth === "string" ? o.keys.auth : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) return null;
  if (p256dh.length < 40 || p256dh.length > 200 || auth.length < 10 || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}

/** Just the address, for turning notifications off. */
export function readEndpoint(b: unknown): string | null {
  const e = (b ?? {}) as { endpoint?: unknown };
  return typeof e.endpoint === "string" && /^https:\/\//.test(e.endpoint) && e.endpoint.length <= 1000 ? e.endpoint : null;
}
