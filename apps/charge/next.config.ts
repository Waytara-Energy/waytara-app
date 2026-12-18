import type { NextConfig } from "next";
import { securityHeaders } from "@waytara/config/security-headers";

// WayTara Charge (charge.waytaraenergy.com): the drivers' site. Phone sign-in (Firebase, with Google's reCAPTCHA) and the payment page (Cashfree).
const PHONE_SIGN_IN = {
  script: ["https://www.google.com", "https://www.gstatic.com", "https://apis.google.com"],
  connect: ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com", "https://www.google.com"],
  frame: ["https://www.google.com", "https://recaptcha.google.com", "https://*.firebaseapp.com"],
};
// the map (phases 2-3): OpenFreeMap's tiles and fonts; the library's worker is served from this site
const MAP = { connect: ["https://tiles.openfreemap.org"], worker: ["blob:"] };
// a picture with a QR code that the driver chose is read in the page itself
const PICTURE = { connect: ["blob:"] };
const PAYMENTS = { script: ["https://sdk.cashfree.com"], connect: ["https://*.cashfree.com"], frame: ["https://*.cashfree.com"], form: ["https://*.cashfree.com"] };

// The new site is the Charge app itself (apps/mobile), built by scripts/build-app.mjs into public/. Until it takes over, a browser gets it after
// opening /new (and the old pages back with /old). Every page of it is the same file; the app reads the address. The API, the invite and pass
// links (/j, /p) and all files stay as they are.
const NEW_SITE = "/:page((?!api/|_next/|_expo/|assets/|images/|maplibre/|qr/|j/|p/|new$|old$|[^/]*\\.[a-z0-9]+$).*)";
// charge-beta (CHARGE_APP_ONLY=1): the app is the whole site, for everyone, without /new. With CHARGE_APP_DATA=server it talks to WayTara's own
// Supabase straight from the browser, so that address is allowed too.
const APP_ONLY = process.env.CHARGE_APP_ONLY === "1";
const OWN_SUPABASE = process.env.CHARGE_APP_DATA === "server" && process.env.CHARGE_APP_SUPABASE_URL ? new URL(process.env.CHARGE_APP_SUPABASE_URL).origin : null;
const OWN = OWN_SUPABASE ? { connect: [OWN_SUPABASE, OWN_SUPABASE.replace(/^http/, "ws")], img: [OWN_SUPABASE] } : { connect: [], img: [] };

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // the pages used to live under /charge on the main site: old links and QR codes printed with /charge/... keep working
  async redirects() {
    return [
      { source: "/charge", destination: "/", permanent: true },
      { source: "/charge/:path*", destination: "/:path*", permanent: true },
    ];
  },
  async rewrites() {
    const has = APP_ONLY ? {} : { has: [{ type: "cookie" as const, key: "wt_new", value: "1" }] };
    return {
      beforeFiles: [
        { source: "/", ...has, destination: "/app.html" },
        { source: NEW_SITE, ...has, destination: "/app.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      // these names change with their contents
      { source: "/_expo/static/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/assets/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      {
        source: "/:path*",
        headers: securityHeaders({
          connectSrc: [...PHONE_SIGN_IN.connect, ...PAYMENTS.connect, ...MAP.connect, ...PICTURE.connect, ...OWN.connect],
          imgSrc: OWN.img,
          workerSrc: MAP.worker,
          scriptSrc: [...PHONE_SIGN_IN.script, ...PAYMENTS.script],
          frameSrc: [...PHONE_SIGN_IN.frame, ...PAYMENTS.frame],
          formAction: PAYMENTS.form,
          camera: true,
          wasm: true,
        }),
      },
    ];
  },
};

export default nextConfig;
