import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(claims: object, head: object = { alg: "RS256", kid: "k1", typ: "JWT" }) {
  const data = `${b64(head)}.${b64(claims)}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`;
}
const now = 1_765_440_000;
const good = { aud: "wt-charge", iss: "https://securetoken.google.com/wt-charge", sub: "uid1", iat: now - 10, auth_time: now - 10, exp: now + 3000, phone_number: "+919876543210" };

beforeEach(() => {
  vi.stubEnv("FIREBASE_PROJECT_ID", "wt-charge");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { "cache-control": "max-age=600" } })));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("verifyFirebasePhoneToken", async () => {
  const { verifyFirebasePhoneToken } = await import("./firebase-verify");
  it("returns the verified phone number", async () => {
    expect(await verifyFirebasePhoneToken(token(good), now)).toEqual({ ok: true, phone: "+919876543210" });
  });
  it("refuses another project, an expired token, no phone, a forged signature and another algorithm", async () => {
    expect((await verifyFirebasePhoneToken(token({ ...good, aud: "other" }), now)).ok).toBe(false);
    expect((await verifyFirebasePhoneToken(token({ ...good, exp: now - 1 }), now)).ok).toBe(false);
    expect((await verifyFirebasePhoneToken(token({ ...good, phone_number: undefined }), now)).ok).toBe(false);
    const t = token(good).split(".");
    expect((await verifyFirebasePhoneToken(`${t[0]}.${b64({ ...good, phone_number: "+911111111111" })}.${t[2]}`, now)).ok).toBe(false);
    expect((await verifyFirebasePhoneToken(token(good, { alg: "none", kid: "k1" }), now)).ok).toBe(false);
  });
});
