// Shared HTTP security headers for both Next apps (imported from each
// next.config.ts). Plain ESM so Next can load it without transpiling the
// workspace package.
//
// CSP note: Next injects small inline bootstrap scripts, so `script-src`
// needs 'unsafe-inline' unless every page is rendered per-request with a
// nonce (which would make marketing pages dynamic and slower). Everything
// else is locked down hard: no third-party script/connect hosts, no framing,
// no <object>, no base-tag hijacking, forms only to self.

/**
 * @param {object} [options]
 * @param {string[]} [options.scriptSrc]   extra script origins (analytics, etc.)
 * @param {string[]} [options.connectSrc]  extra fetch/XHR/WebSocket origins
 * @param {string[]} [options.imgSrc]      extra image origins
 * @param {string[]} [options.workerSrc]   extra worker sources (a map library starts its worker from a blob: URL)
 * @param {string[]} [options.frameSrc]    origins that may be framed (the phone sign-in's reCAPTCHA)
 * @param {string[]} [options.formAction]  extra origins a form may post to (the payment page)
 * @param {boolean} [options.camera]      the site itself may ask for the camera (reading a QR code)
 * @param {boolean} [options.wasm]        WebAssembly may run (the QR code reader)
 * @returns {{ key: string, value: string }[]}
 */
export function securityHeaders(options = {}) {
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseHttp = supabaseUrl ? new URL(supabaseUrl).origin : "";
  const supabaseWs = supabaseHttp.replace(/^http/, "ws");
  // Error reports go to the DSN's ingest host; allow exactly that origin, and only when configured.
  const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const sentryOrigin = sentryDsn ? new URL(sentryDsn).origin : "";
  // The readings service (WayTara backend): the browser asks it for cadence downloads, signed in as the person.
  const gatewayOrigin = new URL(process.env.NEXT_PUBLIC_GATEWAY_URL || "https://hub.waytaraenergy.com").origin;
  // Cloudflare's visitor statistics (Web Analytics): Cloudflare adds its script to every page and it reports back (to the site's own /cdn-cgi/rum
  // or to cloudflareinsights.com). Cookie-free; turned on in the Cloudflare dashboard.
  const cfScript = "https://static.cloudflareinsights.com";
  const cfReport = "https://cloudflareinsights.com";

  const csp = [
    "default-src 'self'",
    // 'unsafe-eval' only in dev (React refresh / source maps need it).
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${options.wasm ? " 'wasm-unsafe-eval'" : ""} ${cfScript} ${(options.scriptSrc ?? []).join(" ")}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabaseHttp} ${(options.imgSrc ?? []).join(" ")}`.trim(),
    // A map library runs in a worker started from a blob: URL; only apps that pass `workerSrc` allow it.
    ...(options.workerSrc?.length ? [`worker-src 'self' ${options.workerSrc.join(" ")}`] : []),
    "media-src 'self'",
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseHttp} ${supabaseWs} ${sentryOrigin} ${gatewayOrigin} ${cfReport} ${(options.connectSrc ?? []).join(" ")}`.replace(/\s+/g, " ").trim(),
    ...(options.frameSrc?.length ? [`frame-src 'self' ${options.frameSrc.join(" ")}`] : []),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action 'self' ${(options.formAction ?? []).join(" ")}`.trim(),
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: `camera=(${options.camera ? "self" : ""}), microphone=(), geolocation=(self), payment=(), usb=()` },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "on" },
  ];
}
