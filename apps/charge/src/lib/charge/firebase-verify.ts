import "server-only";
import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

// Checks a Firebase ID token from the phone sign-in on the driver's site (Firebase Phone Auth sends the OTP), with Google's published keys and
// no SDK: RS256, issued by securetoken.google.com/<project> for this project, not expired, signed in with a phone number. Returns the number.

const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let cache: { keys: Map<string, JsonWebKey>; until: number } | null = null;

async function keys(): Promise<Map<string, JsonWebKey>> {
  if (cache && cache.until > Date.now()) return cache.keys;
  const res = await fetch(JWKS_URL, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Google keys: ${res.status}`);
  const age = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  const body = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  cache = { keys: new Map(body.keys.map((k) => [k.kid, k])), until: Date.now() + Math.min(age, 6 * 3600) * 1000 };
  return cache.keys;
}

const b64json = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;

export function firebaseProject(): string | null {
  return process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null;
}

/** The verified phone number ("+919876543210") in a Firebase ID token, or an error message. */
export async function verifyFirebasePhoneToken(idToken: string, nowSec = Math.floor(Date.now() / 1000)): Promise<{ ok: true; phone: string } | { ok: false; error: string }> {
  const project = firebaseProject();
  if (!project) return { ok: false, error: "Phone sign-in is not set up." };
  const parts = idToken.split(".");
  if (parts.length !== 3) return { ok: false, error: "Bad sign-in token." };
  let head: Record<string, unknown>, claims: Record<string, unknown>;
  try {
    head = b64json(parts[0]);
    claims = b64json(parts[1]);
  } catch {
    return { ok: false, error: "Bad sign-in token." };
  }
  if (head.alg !== "RS256" || typeof head.kid !== "string") return { ok: false, error: "Bad sign-in token." };
  const jwk = (await keys()).get(head.kid);
  if (!jwk) return { ok: false, error: "Sign-in token signed with an unknown key. Try again." };
  const good = verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"));
  if (!good) return { ok: false, error: "Bad sign-in token." };
  const exp = Number(claims.exp), iat = Number(claims.iat), auth = Number(claims.auth_time);
  if (claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}`) return { ok: false, error: "Sign-in token for another app." };
  if (!(exp > nowSec) || !(iat <= nowSec + 300) || !(auth <= nowSec + 300)) return { ok: false, error: "The sign-in expired. Try again." };
  if (typeof claims.sub !== "string" || !claims.sub) return { ok: false, error: "Bad sign-in token." };
  const phone = typeof claims.phone_number === "string" ? claims.phone_number : null;
  if (!phone || !/^\+[1-9][0-9]{7,14}$/.test(phone)) return { ok: false, error: "Sign in with a phone number." };
  return { ok: true, phone };
}
