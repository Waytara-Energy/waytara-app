const CANONICAL = (process.env.NEXT_PUBLIC_CHARGE_ORIGIN || "https://charge.waytaraenergy.com").replace(/\/+$/, "");

/** The site's own public addresses. A redirect only ever goes to one of these (or to a local dev address outside production), never to
 *  whatever a request's Host header says. */
const PUBLIC_HOSTS = new Set(["charge.waytaraenergy.com"]);
const LOCAL_HOST = /^(?:[a-z0-9-]+\.)?localhost(?::\d{1,5})?$|^127\.0\.0\.1(?::\d{1,5})?$/;

/**
 * The address people reached the site on, for building a redirect.
 *
 * Behind the server's proxy (Coolify / Traefik) the app sees its own address as localhost:3000, so `request.url` and `req.nextUrl.origin`
 * point there: a redirect built from them sent people to https://localhost:3000/... The proxy passes the real host on in X-Forwarded-Host
 * (and Host); it is used when it is one of the site's addresses, else the canonical address.
 */
export function publicOrigin(headers: Headers, production = process.env.NODE_ENV === "production"): string {
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0]!.trim().toLowerCase();
  if (PUBLIC_HOSTS.has(host)) return `https://${host}`;
  if (!production && LOCAL_HOST.test(host)) {
    const proto = (headers.get("x-forwarded-proto") ?? "http").split(",")[0]!.trim();
    return `${proto === "https" ? "https" : "http"}://${host}`;
  }
  return CANONICAL;
}
