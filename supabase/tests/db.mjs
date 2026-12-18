// The local test database: Postgres in WebAssembly (PGlite) with a small copy of the Supabase parts the migrations use.
// No Docker needed. Run: node charge-supabase/tests/run.mjs
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, "..");

// PGLITE_DIR: a folder whose node_modules has @electric-sql/pglite, when it is not installed next to these files
async function load(spec, file) {
  if (process.env.PGLITE_DIR) return import(pathToFileURL(join(process.env.PGLITE_DIR, "node_modules", "@electric-sql", "pglite", "dist", file)).href);
  return import(spec);
}

export async function makeDb({ sample = true } = {}) {
  const { PGlite } = await load("@electric-sql/pglite", "index.js");
  const { pgcrypto } = await load("@electric-sql/pglite/contrib/pgcrypto", "contrib/pgcrypto.js");
  const { btree_gist } = await load("@electric-sql/pglite/contrib/btree_gist", "contrib/btree_gist.js");
  const db = new PGlite({ extensions: { pgcrypto, btree_gist } });
  await db.exec("set timezone = 'Asia/Kolkata'");
  await run(db, join(here, "supabase-stub.sql"));
  for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) await run(db, join(root, "migrations", f));
  if (sample) await run(db, join(root, "seed", "sample.sql"));
  return db;
}

export async function run(db, file) {
  try {
    await db.exec(readFileSync(file, "utf8"));
  } catch (e) {
    e.message = `${file.split(/[\\/]/).pop()}: ${e.message}${e.where ? `\n  where: ${e.where}` : ""}`;
    throw e;
  }
}

/** The id the sample data gives a key ("test", "sanjay", "m1"...). */
export const sid = (k) => {
  const h = createHash("md5").update(`waytara-sample:${k}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/**
 * Runs sql as someone: a sample person's key, "anon", or "service". Rolls back unless keep is true.
 * Returns { rows } or { error } (the database's message).
 */
export async function as(db, who, sql, params = [], { keep = false } = {}) {
  let out;
  await db.exec("begin");
  try {
    if (who === "anon") await db.exec("set local role anon");
    else if (who === "service") await db.exec("set local role service_role");
    else {
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: sid(who), role: "authenticated" })]);
      await db.exec("set local role authenticated");
    }
    out = { rows: (await db.query(sql, params)).rows };
  } catch (e) {
    out = { error: e.message };
  }
  await db.exec(keep && !out.error ? "commit" : "rollback");
  return out;
}
