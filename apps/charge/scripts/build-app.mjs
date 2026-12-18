// Builds the WayTara Charge app (apps/mobile) as a website and puts it into public/, where this server hands it out (see rewrites in next.config.ts).
// The app is a workspace of its own with its own packages, so they are installed here first. Run before `next build`.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const out = path.join(import.meta.dirname, "..", "public");
const app = path.join(import.meta.dirname, "..", "..", "mobile");
const made = path.join(app, "dist");

const run = (what, command, args, env = {}) => {
  console.log(`[app] ${what}`);
  const set = { cwd: app, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1", ...env } };
  const r = args ? spawnSync(command, args, set) : spawnSync(command, { ...set, shell: true });
  if (r.status !== 0) throw new Error(`[app] ${what}: failed (${r.error?.message ?? r.status})`);
};

run("installing its packages", "pnpm install --frozen-lockfile --prod=false");
run("the map's worker", process.execPath, ["scripts/map-worker.mjs"]);

const require = createRequire(path.join(app, "package.json"));
rmSync(made, { recursive: true, force: true });
// only these reach the browser; everything else of the server's settings stays out of the app
// CHARGE_APP_DATA=server: the app talks to WayTara's own Supabase (CHARGE_APP_SUPABASE_URL, with its public key) instead of this server's /api/c.
const onServer = process.env.CHARGE_APP_DATA === "server";
const settings = {
  EXPO_PUBLIC_DATA: onServer ? "server" : "live",
  EXPO_PUBLIC_SUPABASE_URL: (onServer ? process.env.CHARGE_APP_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL) ?? "",
  EXPO_PUBLIC_SUPABASE_ANON_KEY: onServer ? (process.env.CHARGE_APP_SUPABASE_ANON_KEY ?? "") : "",
  EXPO_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  EXPO_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};
// --clear: the settings are written into the code, so a cached piece could hold the old ones
run("building the website", process.execPath, [require.resolve("expo/bin/cli"), "export", "--platform", "web", "--output-dir", "dist", "--clear"], { NODE_ENV: "production", ...settings });

for (const d of ["_expo", "assets", "qr"]) rmSync(path.join(out, d), { recursive: true, force: true });
for (const d of ["_expo", "assets"]) if (existsSync(path.join(made, d))) cpSync(path.join(made, d), path.join(out, d), { recursive: true });

// reading a QR code in browsers that cannot do it themselves (iPhone): the reader's code is served from here, not from another company's server
const reader = createRequire(require.resolve("barcode-detector")).resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync(path.join(out, "qr"), { recursive: true });
cpSync(reader, path.join(out, "qr", "zxing_reader.wasm"));

const head = `
    <meta name="robots" content="noindex, nofollow" />
    <meta name="referrer" content="no-referrer" />
    <meta name="description" content="Start, stop and pay for EV charging at WayTara chargers." />
    <meta name="theme-color" content="#000000" />
    <meta name="format-detection" content="telephone=no" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="WayTara Charge" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <link rel="manifest" href="/api/c/manifest" />
    <link rel="icon" href="/icon.png" type="image/png" />
    <link rel="apple-touch-icon" href="/apple-icon.png" />
    <style>html, body { background: #000; color-scheme: dark; overscroll-behavior-y: none }</style>
  </head>`;
const html = readFileSync(path.join(made, "index.html"), "utf8")
  .replace(/<html[^>]*>/, '<html lang="en-IN">')
  .replace(/<title>[^<]*<\/title>/, "<title>WayTara Charge</title>")
  // the page reaches under the notch; the app keeps its own distance
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />')
  .replace(/<link rel="icon"[^>]*>/, "")
  .replace("</head>", head);
if (!html.includes("viewport-fit=cover") || !html.includes("/api/c/manifest")) throw new Error("[app] the page looks different than expected");
writeFileSync(path.join(out, "app.html"), html);
console.log("[app] ready in public/");
