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
const PAYMENTS = { script: ["https://sdk.cashfree.com"], connect: ["https://*.cashfree.com"], frame: ["https://*.cashfree.com"], form: ["https://*.cashfree.com"] };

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
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          connectSrc: [...PHONE_SIGN_IN.connect, ...PAYMENTS.connect, ...MAP.connect],
          workerSrc: MAP.worker,
          scriptSrc: [...PHONE_SIGN_IN.script, ...PAYMENTS.script],
          frameSrc: [...PHONE_SIGN_IN.frame, ...PAYMENTS.frame],
          formAction: PAYMENTS.form,
        }),
      },
    ];
  },
};

export default nextConfig;
