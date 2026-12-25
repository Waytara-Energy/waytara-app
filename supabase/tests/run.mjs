// Every role against every rule, on the sample data. Run: pnpm test:db
// Each check says what someone may or may not do; a failure prints what the database did instead.
import { join } from "node:path";
import { makeDb, as, sid, run, root } from "./db.mjs";

const db = await makeDb();
// The checks below were written for the small sample world (Lakeview, Marina, Palm Court, WayTara Office) as real
// customers that everyone may see. Sample sites are now hidden from all but test accounts and staff, so here those four
// are made ordinary customers and their people ordinary accounts. The Tamil Nadu sample world stays hidden from them;
// "sample sites are only for test accounts" is checked on its own further down.
const SMALL_WORLD = ["c-lakeview", "c-marina", "c-palm", "c-waytara"];
await db.query("update public.customers set is_sample = false where id = any($1::uuid[])", [SMALL_WORLD.map(sid)]);
await db.query("update public.profiles set is_sample = false");
/** Puts the small world back as sample data, for the checks of the sample hub and of removing the sample data. */
const asSample = async (on) => {
  await db.query("update public.customers set is_sample = $2 where id = any($1::uuid[])", [SMALL_WORLD.map(sid), on]);
  await db.query("update public.profiles p set is_sample = $1 from auth.users u where u.id = p.id and u.raw_user_meta_data->>'sample' = 'true'", [on]);
};
let passed = 0;
const failed = [];
const group = (name) => console.log(`\n${name}`);
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed.push(`${name}: ${e.message}`);
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}
const eq = (a, b, what = "") => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const rows = async (who, sql, params) => {
  const r = await as(db, who, sql, params);
  if (r.error) throw new Error(r.error);
  return r.rows;
};
const one = async (who, sql, params) => (await rows(who, sql, params))[0];
/** rupees as whole paise, so a sum such as 957.16 + 100 compares equal */
const paise = (x) => Math.round(Number(x) * 100);
const count = async (who, sql, params) => Number((await one(who, `select count(*)::int n from (${sql}) x`, params)).n);
/** must fail, and the message must contain text */
const refused = async (who, sql, params, text) => {
  const r = await as(db, who, sql, params);
  if (!r.error) throw new Error(`was allowed (${JSON.stringify(r.rows).slice(0, 120)})`);
  if (text && !r.error.toLowerCase().includes(text.toLowerCase())) throw new Error(`refused, but with "${r.error}"`);
};
const keep = async (who, sql, params) => {
  const r = await as(db, who, sql, params, { keep: true });
  if (r.error) throw new Error(r.error);
  return r.rows;
};
const tick = () => db.query("select private.sample_hub_tick()");

const site = (k) => sid(k);
const ALL_PUBLIC = 11; // m1-m5, the Lakeview socket, a4, the Marina visitors' socket, h1, h2, w2

// ─────────────────────────────────────────────────────────────────────────────
group("Setup");
await check("the advisor's points stay fixed: views run as the caller, actions are wrappers, rules ask once, keys are indexed", async () => {
  const q = async (sql) => (await db.query(sql)).rows.map((r) => Object.values(r)[0]);
  eq(await q("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'v' and not ('security_invoker=true' = any (coalesce(c.reloptions, '{}')))"), [], "views as owner:");
  eq(await q("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))"), [], "checked functions in public:");
  eq(await q("select tablename || '.' || policyname from pg_policies where schemaname = 'public' and (coalesce(qual, '') ~ '(?<!SELECT )auth\\.uid\\(\\)' or coalesce(with_check, '') ~ '(?<!SELECT )auth\\.uid\\(\\)')"), [], "rules asking per row:");
  eq(await q("select c.conname from pg_constraint c join pg_namespace n on n.oid = c.connamespace where c.contype = 'f' and n.nspname in ('public', 'private') and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (string_to_array(i.indkey::text, ' ')::int2[])[1:array_length(c.conkey, 1)] = c.conkey)"), [], "keys without index:");
  eq(await q("select has_schema_privilege('anon', 'private', 'usage')"), [false], "visitors reach private:");
});
await check("running the advisor fix again changes nothing", async () => {
  await run(db, join(root, "migrations", "20261219001100_advisor.sql"));
  eq(Number((await db.query("select count(*) n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('private', 'visitor') and p.proname = 'start_charge'")).rows[0].n), 1);
});
await check("every public table has row security on", async () => {
  const r = await db.query("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  eq(r.rows.map((x) => x.relname), []);
});
await check("signed-in people cannot write to any table directly, except their own few", async () => {
  const r = await db.query(`select table_name, privilege_type from information_schema.role_table_grants
     where grantee in ('authenticated', 'anon') and table_schema = 'public' and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
     group by 1, 2 order by 1, 2`);
  const tables = [...new Set(r.rows.map((x) => x.table_name))].sort();
  eq(tables, ["family_members", "push_tokens", "vehicles"], "tables with insert/update/delete:");
});
await check("functions in public run only for those granted (none for everyone)", async () => {
  const r = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))`);
  eq(r.rows.map((x) => x.proname), []);
});
await check("every SECURITY DEFINER function has a fixed search_path", async () => {
  const r = await db.query(`select n.nspname || '.' || p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')`);
  eq(r.rows.map((x) => x.f), []);
});

// ─────────────────────────────────────────────────────────────────────────────
group("Not signed in (the public map)");
await check("sees only public chargers at public sites", async () => eq(await count("anon", "select id from public.chargers"), ALL_PUBLIC));
await check("finds them near a point", async () => eq(await count("anon", "select * from public.chargers_near(13.04, 80.24, 25)"), ALL_PUBLIC));
await check("cannot read people, lists or charges", async () => {
  await refused("anon", "select * from public.profiles", [], "permission denied");
  await refused("anon", "select * from public.access_entries", [], "permission denied");
  await refused("anon", "select * from public.sessions", [], "permission denied");
});
await check("cannot start a charge or call any action", async () => {
  await refused("anon", "select public.start_charge($1)", [sid("m2")], "permission denied");
  await refused("anon", "select public.save_access_entry($1, null, '9840000001', 'X', 'guest')", [site("lakeview")], "permission denied");
});
await check("the legal advisor's notes open only with a review key, and never as a table", async () => {
  await refused("anon", "select * from public.legal_notes", [], "permission denied");
  await refused("anon", "select * from public.legal_notes_read('wrong')", [], "not valid");
  await refused("test", "select * from public.legal_notes_read(null)", [], "not valid");
  await refused("anon", "select public.legal_note_save('wrong', 'terms', '_overall', 'x')", [], "not valid");
  await db.query("insert into private.legal_review_keys (hash, name) values (encode(extensions.digest('test-review-key', 'sha256'), 'hex'), 'Test advisor')");
  await keep("anon", "select public.legal_note_save('test-review-key', 'terms', '_overall', 'Looks fine')");
  const r = await rows("anon", "select * from public.legal_notes_read('test-review-key')");
  eq(r.map((x) => [x.doc, x.section, x.note, x.updated_by]), [["terms", "_overall", "Looks fine", "Test advisor"]]);
  await db.query("delete from public.legal_notes");
  await db.query("delete from private.legal_review_keys");
});

// ─────────────────────────────────────────────────────────────────────────────
group("Driver (99999 00001, on WayTara Office's list)");
await check("sees the public chargers and the private one on their list (ZEV Point), nothing else", async () => {
  const r = await rows("test", "select code from public.chargers order by code");
  eq(r.length, ALL_PUBLIC + 1);
  eq(r.some((x) => x.code === "440101"), true, "ZEV Point visible:");
  eq(r.some((x) => ["410106", "420101", "420102", "420103", "430103"].includes(x.code)), false, "other private chargers visible:");
});
await check("sees only their own profile, charges and list entry", async () => {
  eq(await count("test", "select id from public.profiles"), 1);
  const s = await rows("test", "select distinct user_id from public.sessions");
  eq(s.every((x) => x.user_id === sid("test")), true, "only own charges:");
  eq(await count("test", "select id from public.access_entries"), 1);
});
await check("cannot read the phone numbers on any list", async () => refused("test", "select phone from public.access_entries", [], "permission denied"));
await check("sees no management data", async () => {
  eq(await count("test", "select id from public.site_people"), 0);
  eq(await count("test", "select id from public.site_team"), 0);
  eq(await count("test", "select id from public.site_sessions"), 0);
  eq(await count("test", "select id from public.units"), 0);
  eq(await count("test", "select id from public.bills"), 0);
  eq(await count("test", "select id from public.payouts"), 0);
});
await check("their wallet is what they added less what their charges took, and never ran below zero", async () => {
  const w = await one("test", "select balance from public.my_wallet");
  // added: top-ups, and what UPI charges did not use (that goes into the wallet)
  const added = await one("test", "select coalesce(sum(amount), 0) s from public.wallet_entries where kind in ('topup', 'refund')");
  const spent = await one("test", "select coalesce(sum(cost), 0) s from public.sessions where pay_method = 'wallet' and not is_test");
  eq(Math.round(Number(w.balance) * 100), Math.round((Number(added.s) - Number(spent.s)) * 100));
  const low = await one("test", "select coalesce(min(s), 0) m from (select sum(amount) over (order by created_at, id) s from public.wallet_entries) x");
  eq(Number(low.m) >= 0, true);
});
await check("ZEV Point is free for them; B2 · AC 6 is closed to them", async () => {
  const q = await one("test", "select public.charger_quote($1) q", [sid("w1")]);
  eq(q.q.can_charge, true);
  eq(q.q.rule, "free");
  await refused("test", "select public.charger_quote($1)", [sid("m6")], "registered numbers");
});
await check("cannot do staff, owner or hub things", async () => {
  await refused("test", "select public.staff_save_customer(null, 'X Ltd')", [], "only waytara admin");
  await refused("test", "select public.save_team_member($1, null, '9876543210', 'X', 'manager')", [site("waytara")], "only the owner");
  await refused("test", "select public.save_access_entry($1, null, '9876543210', 'X', 'guest')", [site("waytara")], "cannot change who may charge");
  await refused("test", "select public.hub_heartbeat('SAMPLE-WT-AC')", [], "permission denied");
  await refused("test", "select public.set_charger($1, '{\"price_per_kwh\": 1}')", [sid("w2")], "not given");
});
await check("cannot write to tables directly", async () => {
  await refused("test", "insert into public.access_entries (site_id, phone, name, kind) values ($1, '+919876543210', 'X', 'guest')", [site("waytara")], "permission denied");
  await refused("test", "update public.chargers set price_per_kwh = 1", [], "permission denied");
  await refused("test", "insert into public.sessions (charger_id, pay_method) values ($1, 'free')", [sid("w1")], "permission denied");
  await refused("test", "insert into public.wallet_entries (user_id, kind, amount) values ($1, 'topup', 99999)", [sid("test")], "permission denied");
});
await check("can change their own name, not someone else's", async () => {
  eq((await rows("test", "update public.profiles set name = 'Renamed' where id = $1 returning id", [sid("test")])).length, 1);
  eq((await rows("test", "update public.profiles set name = 'Hacked' where id = $1 returning id", [sid("karthik")])).length, 0);
});
await check("a family member can only be added for themselves", async () => {
  await refused("test", "insert into public.family_members (owner_id, phone, name) values ($1, '+919876500001', 'X')", [sid("karthik")], "row-level security");
});
await check("charges for free at ZEV Point, start to finish", async () => {
  const [{ id }] = await keep("test", "select public.start_charge($1, 1::smallint, null, 'free') id", [sid("w1")]);
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "pending");
  await tick();
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "charging");
  await refused("test", "select public.start_charge($1, 1::smallint, null, 'free')", [sid("w1")], "charging already");
  await keep("test", "select public.stop_charge($1)", [id]);
  await tick();
  const s = await one("service", "select status, stop_reason, settled_at is not null settled, cost from public.sessions where id = $1", [id]);
  eq([s.status, s.stop_reason, s.settled, Number(s.cost)], ["finished", "driver", true, 0]);
});
await check("their family member (Anu) charges on their account, at ZEV Point too", async () => {
  const q = await one("anu", "select public.charger_quote($1) q", [sid("w1")]);
  eq(q.q.can_charge, true);
  eq(q.q.family_member_id !== null, true, "on the family account:");
});
await check("books Gate DC, cannot book the same time twice, and cancels", async () => {
  const at = "now() + interval '3 hours'";
  const [{ id }] = await keep("test", `select public.book($1, ${at}, 60) id`, [sid("w2")]);
  await refused("rahul", `select public.book($1, ${at} + interval '10 minutes', 60)`, [sid("w2")], "taken");
  await keep("test", "select public.cancel_booking($1)", [id]);
  eq((await one("service", "select status from public.bookings where id = $1", [id])).status, "cancelled");
});
await check("cannot cancel someone else's booking", async () => refused("test", "select public.cancel_booking($1)", [sid("b1")], "not yours"));
await check("rates their own finished charge only", async () => {
  const s = await one("service", "select id from public.sessions where user_id = $1 and status = 'finished' limit 1", [sid("test")]);
  await keep("test", "select public.add_review($1, 5::smallint, 'Good')", [s.id]);
  const other = await one("service", "select id from public.sessions where user_id = $1 and status = 'finished' limit 1", [sid("karthik")]);
  await refused("test", "select public.add_review($1, 1::smallint, 'Bad')", [other.id], "rate a charge of yours");
});
await check("support chat: photos from the own folder only, closed chats are rated once by the driver", async () => {
  const [{ r }] = await keep("test", "select public.report_problem('other', 'The screen of the charger is blank today.') r");
  const mine = `${sid("test")}/${r}/a.jpg`;
  await keep("test", "select public.report_reply($1, '', false, $2)", [r, [mine]]);
  eq((await one("service", "select files from public.report_messages where report_id = $1 and cardinality(files) > 0", [r])).files, [mine]);
  await refused("test", "select public.report_reply($1, 'look', false, $2)", [r, [`${sid("karthik")}/${r}/b.jpg`]], "not part of this chat");
  await refused("test", "select public.report_reply($1, '', false, '{}')", [r], "write a message");
  await refused("test", "select public.rate_report($1, 5, 'Quick')", [r], "after it is closed");
  await keep("test", "select public.report_reply($1, 'Closed by the driver.', true)", [r]);
  await refused("test", "select public.report_reply($1, 'one more', false)", [r], "closed");
  await keep("test", "select public.rate_report($1, 5, 'Quick help')", [r]);
  eq((await one("service", "select rating from public.reports where id = $1", [r])).rating, 5);
  await refused("karthik", "select public.rate_report($1, 1)", [r], "a chat of yours");
});

await check("site details, peak prices and receipt numbers: only the owner or manager sets them, receipts run in a series", async () => {
  // the site's details are the owner's or manager's, not WayTara's and not a driver's
  await refused("test", "select public.save_site_info($1, '{\"update_text\": \"Hi\"}')", [site("marina")], "only the owner or manager");
  await keep("sanjay", "select public.save_site_info($1, $2)", [site("marina"), { update_text: "Visitors parking, gate 2", note: "Basement B2, follow the green signs", facilities: ["restroom", "cafe", "cctv"], open_from: 420, open_to: 1380, weekend_from: null, weekend_to: null }]);
  const m = await one("service", "select update_text, note, facilities, open_from, open_to from public.sites where id = $1", [site("marina")]);
  eq([m.update_text, m.note, m.open_from, m.open_to], ["Visitors parking, gate 2", "Basement B2, follow the green signs", 420, 1380]);
  await refused("sanjay", "select public.save_site_info($1, $2)", [site("marina"), { facilities: ["restroom", "cafe", "cctv", "wifi", "atm", "shop"] }], "up to 5");
  await refused("sanjay", "select public.save_site_info($1, $2)", [site("marina"), { open_from: 420 }], "both the opening and the closing");
  await keep("sanjay", "select public.save_site_info($1, $2)", [site("marina"), { open_from: null, open_to: null }]);
  // price bands: the band of the moment sets the price; overlaps are refused; drivers cannot set them
  await refused("test", "select public.set_price_bands($1, '[]')", [sid("m1")], "not given");
  await refused("sanjay", "select public.set_price_bands($1, $2)", [sid("m1"), [{ days: "all", hours_from: 360, hours_to: 600, price_per_kwh: 18 }, { days: "weekdays", hours_from: 540, hours_to: 720, price_per_kwh: 12 }]], "overlap");
  await keep("sanjay", "select public.set_price_bands($1, $2)", [sid("m1"), [{ days: "all", hours_from: 0, hours_to: 1440, price_per_kwh: 25 }]]);
  eq(Number((await one("service", "select private.band_price($1, 20, 'Asia/Kolkata') p", [sid("m1")])).p), 25, "the band's price:");
  eq(await count("test", "select id from public.price_bands where charger_id = $1", [sid("m1")]), 1, "drivers see the bands:");
  await keep("sanjay", "select public.set_price_bands($1, '[]')", [sid("m1")]);
  eq(Number((await one("service", "select private.band_price($1, 20, 'Asia/Kolkata') p", [sid("m1")])).p), 20, "back to the usual price:");
  // receipts: CODE/26-27/000001 per seller and year, no gaps, at most 16 characters; nothing else can change the series
  eq((await one("service", "select private.fy_of('2027-03-31 23:00+05:30') a, private.fy_of('2027-04-01 00:10+05:30') b")), { a: "26-27", b: "27-28" });
  const nos = await rows("service", "select se.receipt_no, s.customer_id from public.sessions se join public.chargers c on c.id = se.charger_id join public.sites s on s.id = c.site_id where se.settled_at is not null and se.kwh > 0");
  eq(nos.length > 0, true, "settled charges in the sample:");
  eq(nos.every((x) => /^[A-Z0-9]{3}\/(\d{2}-\d{2}|TEST)\/\d{6}$/.test(x.receipt_no) && x.receipt_no.length <= 16), true, "the pattern:");
  const series = new Map();
  for (const x of nos) { const k = x.receipt_no.replace(/\/\d{6}$/, ""); series.set(k, [...(series.get(k) ?? []), Number(x.receipt_no.slice(-6))]); }
  for (const [k, n] of series) eq(n.sort((a, b) => a - b), n.map((_, i) => i + 1), `no gaps in ${k}:`);
  eq((await one("service", "select receipt_code from public.customers where id = $1", [sid("c-waytara")])).receipt_code, "WTO");
  await refused("sanjay", "select private.next_receipt($1, '26-27')", [sid("c-lakeview")], "permission denied");
});

// ─────────────────────────────────────────────────────────────────────────────
group("Owner (Sanjay R: Lakeview, Marina, Palm; viewer at WayTara Office)");
await check("sees the lists of their three sites with numbers, and none at WayTara Office", async () => {
  eq(await count("sanjay", "select id from public.site_people where site_id = $1", [site("lakeview")]), 9);
  eq(await count("sanjay", "select id from public.site_people where site_id = $1", [site("marina")]), 6);
  eq(await count("sanjay", "select id from public.site_people where site_id = $1", [site("palm")]), 4);
  const p = await rows("sanjay", "select phone from public.site_people where site_id = $1", [site("lakeview")]);
  eq(p.every((x) => x.phone.startsWith("+91") && !x.phone.includes("•")), true, "full numbers:");
  eq(await count("sanjay", "select id from public.site_people where site_id = $1 and phone like '%•%'", [site("waytara")]), 3);
});
await check("sees and runs the team at their sites; not at WayTara Office", async () => {
  eq(await count("sanjay", "select id from public.site_team where site_id = $1", [site("lakeview")]), 8);
  eq(await count("sanjay", "select id from public.site_team where site_id = $1", [site("waytara")]), 0);
  await keep("sanjay", "select public.save_team_member($1, null, '98400 11111', 'New operator', 'operator', null, array[$2]::uuid[])", [site("lakeview"), sid("m2")]);
  await refused("sanjay", "select public.save_team_member($1, null, '9840011112', 'X', 'manager')", [site("waytara")], "only the owner");
});
await check("cannot make anyone an owner (WayTara admin does that)", async () => {
  await refused("sanjay", "select public.save_team_member($1, null, '9840011113', 'X', 'owner')", [site("lakeview")], "waytara admin");
  await refused("sanjay", "select public.staff_set_owner($1, '9840011113', 'X')", [sid("c-lakeview")], "only waytara admin");
});
await check("sees money: charges with amounts, bills and payouts", async () => {
  eq((await count("sanjay", "select id from public.site_sessions where site_id = $1 and cost is not null", [site("lakeview")])) > 0, true);
  eq((await count("sanjay", "select id from public.bills where site_id = $1", [site("lakeview")])) > 0, true);
  eq((await count("sanjay", "select id from public.payouts where customer_id = $1", [sid("c-lakeview")])) > 0, true);
  eq(await count("sanjay", "select id from public.payouts where customer_id = $1", [sid("c-waytara")]), 0);
});
await check("changes a price; a wrong price is refused", async () => {
  await keep("sanjay", "select public.set_charger($1, '{\"price_per_kwh\": 21}')", [sid("m2")]);
  await refused("sanjay", "select public.set_charger($1, '{\"price_per_kwh\": 500}')", [sid("m2")], "between");
});
await check("cannot turn off a charger while a car charges on it, unless they end the charge", async () => {
  await refused("sanjay", "select public.set_charger($1, '{\"down\": \"maintenance\"}')", [sid("m1")], "a car is charging");
});

// ─────────────────────────────────────────────────────────────────────────────
group("Manager (Kavya S, Lakeview Mall)");
await check("sees the mall's list with numbers, nothing at Marina", async () => {
  eq(await count("kavya", "select id from public.site_people where site_id = $1", [site("lakeview")]), 9);
  eq(await count("kavya", "select id from public.site_people where site_id = $1", [site("marina")]), 0);
  eq(await count("kavya", "select id from public.units where site_id = $1", [site("marina")]), 0);
});
await check("does not see or change the team (owner only)", async () => {
  eq(await count("kavya", "select id from public.site_team"), 0);
  await refused("kavya", "select public.save_team_member($1, null, '9840022221', 'X', 'viewer')", [site("lakeview")], "only the owner");
});
await check("adds and removes a number, makes an offer, changes a store", async () => {
  const [{ id }] = await keep("kavya", "select public.save_access_entry($1, null, '9840022222', 'Guest of the mall', 'guest', null, null, 'free', null, 5) id", [site("lakeview")]);
  await refused("kavya", "select public.save_access_entry($1, null, '9840022222', 'Again', 'guest')", [site("lakeview")], "on the list already");
  await keep("kavya", "select public.remove_access_entry($1)", [id]);
  await keep("kavya", "select public.save_offer($1, null, 'Sunday special', 'percent_off', 10)", [site("lakeview")]);
  await keep("kavya", "select public.save_unit($1, $2, 'store', 'Brew Lane Café', array[$3, $4]::uuid[], 320)", [site("lakeview"), sid("u-cafe"), sid("m5"), sid("m6")]);
});
await check("cannot give a store an admin (owner only)", async () => {
  await refused("kavya", "select public.save_unit($1, $2, 'store', 'Brew Lane Café', array[$3]::uuid[], 320, '9840022223', 'X')", [site("lakeview"), sid("u-cafe"), sid("m5")], "only the owner");
});
await check("sees amounts on charges", async () => eq((await count("kavya", "select id from public.site_sessions where cost is not null")) > 0, true));
await check("answers a request for more kWh", async () => {
  const r = await one("kavya", "select ask_id from public.site_people where ask_id is not null limit 1");
  await keep("kavya", "select public.answer_request($1, true)", [r.ask_id]);
  eq(Number((await one("service", "select extra_kwh from public.access_entries where id = $1", [sid("p5")])).extra_kwh), 10);
});

// ─────────────────────────────────────────────────────────────────────────────
group("Operator (Ravi T: B2 · DC 1, DC 2 and AC 3 only)");
await check("as the team, sees only their three chargers' charges", async () => {
  const r = await rows("ravi", "select distinct charger_id from public.site_sessions");
  eq(r.every((x) => [sid("m1"), sid("m2"), sid("m3")].includes(x.charger_id)), true, "only their chargers:");
  eq(r.length > 0, true);
});
await check("sees no amounts, bills, payouts or team", async () => {
  eq(await count("ravi", "select id from public.site_sessions where cost is not null"), 0);
  eq(await count("ravi", "select id from public.bills"), 0);
  eq(await count("ravi", "select id from public.payouts"), 0);
  eq(await count("ravi", "select id from public.site_team"), 0);
});
await check("sees only the people on their chargers, numbers hidden", async () => {
  const p = await rows("ravi", "select name, phone from public.site_people");
  eq(p.map((x) => x.name), ["Rekha P"], "people:");
  eq(p.every((x) => x.phone.includes("•")), true, "hidden numbers:");
});
await check("puts their charger under maintenance; not another's", async () => {
  await keep("ravi", "select public.set_charger($1, '{\"down\": \"maintenance\", \"down_note\": \"Cleaning\"}')", [sid("m2")]);
  await keep("ravi", "select public.set_charger($1, '{\"down\": null}')", [sid("m2")]);
  await refused("ravi", "select public.set_charger($1, '{\"down\": \"maintenance\"}')", [sid("m4")], "not given");
});
await check("cannot change prices, people or offers", async () => {
  await refused("ravi", "select public.set_charger($1, '{\"price_per_kwh\": 18}')", [sid("m2")], "only the owner or manager");
  await refused("ravi", "select public.save_access_entry($1, null, '9840033331', 'X', 'guest')", [site("lakeview")], "cannot change who may charge");
  await refused("ravi", "select public.save_offer($1, null, 'X offer', 'percent_off', 10)", [site("lakeview")], "cannot make offers");
});
await check("starts a charge for a walk-in on their charger, and stops someone's charge on it", async () => {
  const [{ id }] = await keep("ravi", "select public.team_start($1) id", [sid("m2")]);
  await tick();
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "charging");
  await keep("ravi", "select public.stop_charge($1)", [id]);
  await tick();
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "finished");
  await refused("ravi", "select public.team_start($1)", [sid("m5")], "not given");
});

// ─────────────────────────────────────────────────────────────────────────────
group("Viewer (Deepa G, Lakeview Mall)");
await check("sees the list with numbers hidden and changes nothing", async () => {
  const p = await rows("deepa", "select phone from public.site_people where site_id = $1", [site("lakeview")]);
  eq(p.length, 9);
  eq(p.every((x) => x.phone.includes("•")), true, "hidden numbers:");
  await refused("deepa", "select public.set_charger($1, '{\"down\": \"maintenance\"}')", [sid("m2")], "can see these");
  await refused("deepa", "select public.save_access_entry($1, null, '9840044441', 'X', 'guest')", [site("lakeview")], "cannot change who may charge");
  await refused("deepa", "select public.team_start($1)", [sid("m2")], "not given");
});
await check("sees no amounts, bills or payouts; sees ratings", async () => {
  eq(await count("deepa", "select id from public.site_sessions where cost is not null"), 0);
  eq(await count("deepa", "select id from public.bills"), 0);
  eq(await count("deepa", "select id from public.payouts"), 0);
  eq((await count("deepa", "select id from public.reviews where charger_id = $1", [sid("m4")])) > 0, true);
});

// ─────────────────────────────────────────────────────────────────────────────
group("Store admin (Divya M, Brew Lane Café: AC 5 and AC 6)");
await check("sees only the café: its people, its unit, its chargers' charges by its people", async () => {
  eq((await rows("divya", "select name from public.site_people order by name")).map((x) => x.name), ["Joseph A", "Lakshmi V", "Meena R"]);
  eq((await rows("divya", "select name from public.units")).map((x) => x.name), ["Brew Lane Café"]);
  const s = await rows("divya", "select distinct unit_id from public.site_sessions");
  eq(s.map((x) => x.unit_id), [sid("u-cafe")], "only café charges:");
});
await check("sees its own bill only", async () => {
  const b = await rows("divya", "select distinct unit_id from public.bills");
  eq(b.map((x) => x.unit_id), [sid("u-cafe")]);
});
await check("sees no other store's offers, no payouts, no team", async () => {
  eq((await rows("divya", "select title from public.offers where unit_id is not null")).map((x) => x.title), ["Café customers, first 5 kWh free"]);
  eq(await count("divya", "select id from public.payouts"), 0);
  eq(await count("divya", "select id from public.site_team"), 0);
});
await check("adds a person to the café only, and only with the café's chargers", async () => {
  const [{ id }] = await keep("divya", "select public.save_access_entry($1, null, '9840055551', 'New barista', 'employee', $2, null, 'free', null, 10) id", [site("lakeview"), sid("u-trend")]);
  eq((await one("service", "select unit_id from public.access_entries where id = $1", [id])).unit_id, sid("u-cafe"), "forced into the café:");
  await refused("divya", "select public.save_access_entry($1, null, '9840055552', 'X', 'employee', null, array[$2]::uuid[])", [site("lakeview"), sid("m1")], "not yours to give");
});
await check("cannot change another store's people or offers", async () => {
  await refused("divya", "select public.remove_access_entry($1)", [sid("p4")], "not one of yours");
  await refused("divya", "select public.remove_offer($1)", [sid("o3")], "not one of yours");
  await refused("divya", "select public.save_offer($1, $2, 'Take over', 'percent_off', 90)", [site("lakeview"), sid("o1")], "not one of yours");
});
await check("makes an offer for the café, paid by the café", async () => {
  const [{ id }] = await keep("divya", "select public.save_offer($1, null, 'Coffee and charge', 'percent_off', 10) id", [site("lakeview")]);
  eq((await one("service", "select unit_id, audience from public.offers where id = $1", [id])), { unit_id: sid("u-cafe"), audience: "everyone" });
});
await check("cannot run chargers, change prices, stores or the team", async () => {
  await refused("divya", "select public.team_start($1)", [sid("m5")], "not given");
  await refused("divya", "select public.set_charger($1, '{\"price_per_kwh\": 10}')", [sid("m5")], "only the owner or manager");
  await refused("divya", "select public.save_unit($1, null, 'store', 'My other shop', array[$2]::uuid[])", [site("lakeview"), sid("m5")], "only the owner or manager");
  await refused("divya", "select public.save_team_member($1, null, '9840055553', 'X', 'viewer')", [site("lakeview")], "only the owner");
});

// ─────────────────────────────────────────────────────────────────────────────
group("Flat admin (Naveen K, Flat 4B at Marina Heights)");
await check("sees only Flat 4B's people and unit", async () => {
  eq((await rows("naveen", "select name from public.site_people order by name")).map((x) => x.name), ["Kiran (guest of 4B)", "Mohan (driver)", "Naveen K"]);
  eq((await rows("naveen", "select name from public.units")).map((x) => x.name), ["Flat 4B"]);
  eq(await count("naveen", "select id from public.site_people where site_id = $1", [site("lakeview")]), 0);
});
await check("cannot touch Flat 1A's people", async () => refused("naveen", "select public.remove_access_entry($1)", [sid("q1")], "not one of yours"));

// ─────────────────────────────────────────────────────────────────────────────
group("A person on a list, paused or at the wrong time");
await check("a paused number cannot charge at a private charger", async () => {
  await db.query("update public.access_entries set paused = true where id = $1", [sid("q3")]);
  const q = await one("naveen", "select public.charger_quote($1) q", [sid("a2")]);
  eq(q.q.can_charge, false);
  await db.query("update public.access_entries set paused = false where id = $1", [sid("q3")]);
});
await check("a removed number loses the private charger at once", async () => {
  // Lalitha (Flat 1A's family) is only on the list; Gayathri would keep it, as Flat 2C's admin is on the site's team
  await db.query("update public.access_entries set removed_at = now() where id = $1", [sid("q2")]);
  await refused("lalitha", "select public.charger_quote($1)", [sid("a1")], "registered numbers");
  await db.query("update public.access_entries set removed_at = null where id = $1", [sid("q2")]);
});
await check("someone whose number is added later is linked when they sign in", async () => {
  await db.query("insert into auth.users (id, phone) values (gen_random_uuid(), '919999900104')");
  const r = await db.query("select user_id is not null linked from public.site_members where phone = '+919999900104'");
  eq(r.rows[0].linked, true);
  await db.query("delete from auth.users where phone = '919999900104'");
});

// ─────────────────────────────────────────────────────────────────────────────
group("WayTara staff");
await check("admin sets up a customer, site, charger and its owner", async () => {
  const [{ c }] = await keep("s-admin", "select public.staff_save_customer(null, 'Test Hospital', 'Test Hospital Trust') c");
  const [{ s }] = await keep("s-admin", "select public.staff_save_site(null, $1, 'Test Hospital', 'hospital', 'Anna Salai', 'Teynampet', 13.04, 80.25) s", [c]);
  await keep("s-admin", `select public.staff_save_charger(null, $1, '450101', 'Gate 1', 'TEST-HOSP-1', 'dc', 30, '[{"number": 1, "type": "ccs2", "max_kw": 30}]')`, [s]);
  await keep("s-admin", "select public.staff_set_owner($1, '9840066661', 'Hospital owner')", [c]);
  eq(Number((await one("service", "select count(*) n from public.customer_owners where customer_id = $1", [c])).n), 1);
});
await check("engineer sets up chargers but cannot give the owner role", async () => {
  await refused("s-eng", "select public.staff_set_owner($1, '9840066662', 'X')", [sid("c-lakeview")], "only waytara admin");
  await refused("s-eng", "select public.staff_save_customer(null, 'X Ltd')", [], "only waytara admin");
});
await check("support sees every site's list but cannot set up chargers", async () => {
  eq((await count("s-support", "select id from public.site_people")) >= 22, true);
  await refused("s-support", `select public.staff_save_charger(null, $1, '450102', 'X', 'TEST-X', 'ac', 7, '[{"number": 1, "type": "type2"}]')`, [site("lakeview")], "only waytara admin or engineers");
});
await check("a real customer can never be deleted, only closed", async () => {
  const c = await one("service", "select id from public.customers where name = 'Test Hospital'");
  const r = await as(db, "service", "delete from public.customers where id = $1", [c.id]);
  if (!r.error || !r.error.includes("never deleted")) throw new Error(r.error || "was deleted");
});

// ─────────────────────────────────────────────────────────────────────────────
group("The hub (service login only)");
await check("a charger signs in with its password, not with a wrong one", async () => {
  eq((await one("service", "select public.hub_charger_auth('SAMPLE-LV-DC2', 'sample-charger-410102') ok")).ok, true);
  eq((await one("service", "select public.hub_charger_auth('SAMPLE-LV-DC2', 'wrong') ok")).ok, false);
});
await check("a charger the hub stops hearing from goes offline", async () => {
  await asSample(true); // the pretend car plugs in only at sample sites
  await db.query("update public.chargers set last_heard_at = now() - interval '10 minutes' where code = '420102'");
  await db.query("select private.mark_offline()");
  eq((await db.query("select status from public.chargers where code = '420102'")).rows[0].status, "offline");
  await tick();
  // back online, with the pretend car of the sample hub plugged in again (Bay 2 is on its list)
  eq((await db.query("select status from public.chargers where code = '420102'")).rows[0].status, "preparing");
  await asSample(false);
});
await check("a charge is paid from the wallet: GST goes on top of the price, it stops when the money is used, the rest stays in the wallet", async () => {
  await db.query("update public.sites set test_mode = false where id = $1", [site("lakeview")]);
  // money in rahul's wallet
  const [{ p }] = await keep("rahul", "select public.new_payment('topup', 500) p");
  await db.query("select public.payment_paid($1, 'pay_t1', 'upi', 'UTR1', 'evt_t1', '{}')", [p]);
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  await db.query("update public.bookings set status = 'cancelled' where id = $1", [sid("b1")]);
  const [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', null, 100) id", [sid("m3")]);
  eq(Number((await one("rahul", "select spendable from public.my_wallet")).spendable), before - 100, "set aside:");
  await tick();
  const s = await one("service", "select ocpp_transaction_id t, meter_start_wh m, price_per_kwh p, gst_rate g from public.sessions where id = $1", [id]);
  // the price may have an offer on it at this hour; GST (18 %) goes on top of it
  const price = Number(s.p), rate = Number(s.g ?? 0);
  eq(rate, 18, "GST rate:");
  const withTax = price * (1 + rate / 100);
  const under = Math.floor((90 / withTax) * 1000), over = Math.ceil((101 / withTax) * 1000), end = Math.round((100 / withTax) * 1000);
  await db.query("select public.hub_sample('SAMPLE-LV-AC3', $1, now(), $2, 17.6, 50::smallint)", [s.t, Number(s.m) + under]);
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "charging");
  await db.query("select public.hub_sample('SAMPLE-LV-AC3', $1, now() + interval '1 second', $2, 17.6, 60::smallint)", [s.t, Number(s.m) + over]);
  eq((await one("service", "select status, stop_reason from public.sessions where id = $1", [id])), { status: "stopping", stop_reason: "paid_used" });
  await db.query("select public.hub_session_stop('SAMPLE-LV-AC3', $1, $2, now(), 'Remote')", [s.t, Number(s.m) + end - 300]);
  const f = await one("service", "select status, kwh, cost, gst_amount from public.sessions where id = $1", [id]);
  eq(f.status, "finished");
  const base = Math.round((Math.floor(Number(f.kwh) * 100 + 1e-6) / 100) * price * 100) / 100;
  const gst = Math.round(base * rate) / 100;
  eq(Number(f.cost), Math.min(100, Math.round((base + gst) * 100) / 100), "cost with GST:");
  eq(Number(f.gst_amount), Number(f.cost) < 100 ? gst : Math.round((100 - 100 / (1 + rate / 100)) * 100) / 100, "GST:");
  // only what was used left the wallet
  const w = await one("rahul", "select balance, spendable from public.my_wallet");
  eq(Math.round(Number(w.balance) * 100), Math.round((before - Number(f.cost)) * 100), "balance:");
  eq(Number(w.spendable), Number(w.balance), "nothing set aside any more:");
  await db.query("update public.sites set test_mode = true where id = $1", [site("lakeview")]);
});
await check("a kWh charge sets aside the exact price with GST and never bills more than the kWh asked for", async () => {
  await db.query("update public.sites set test_mode = false where id = $1", [site("lakeview")]);
  // the car of the charge before has gone: the plug is free again
  await db.query("update public.connectors set status = 'available' where charger_id = $1", [sid("m3")]);
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  const [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', 1, null) id", [sid("m3")]);
  await tick();
  const s = await one("service", "select ocpp_transaction_id t, meter_start_wh m, price_per_kwh p, gst_rate g, prepaid from public.sessions where id = $1", [id]);
  const shown = Math.round(Number(s.p) * (1 + Number(s.g) / 100) * 100) / 100;
  eq(Number(s.prepaid), shown, "set aside, to the paisa:");
  // the charger stops 12 Wh late, as in the test charge of 25 Dec
  await db.query("select public.hub_sample('SAMPLE-LV-AC3', $1, now(), $2, 3.3, 50::smallint)", [s.t, Number(s.m) + 1012]);
  await db.query("select public.hub_session_stop('SAMPLE-LV-AC3', $1, $2, now(), 'Remote')", [s.t, Number(s.m) + 1012]);
  const f = await one("service", "select kwh, cost from public.sessions where id = $1", [id]);
  eq(Number(f.kwh), 1.012, "kWh measured:");
  eq(Number(f.cost), shown, "billed what was shown, not the 12 Wh after:");
  eq(Math.round(Number((await one("rahul", "select balance from public.my_wallet")).balance) * 100), Math.round((before - shown) * 100), "balance:");
  await db.query("update public.sites set test_mode = true where id = $1", [site("lakeview")]);
});
await check("the hub's start request says where to stop, and the hub's reasons for stopping reach the receipt", async () => {
  await db.query("update public.sites set test_mode = false where id = $1", [site("lakeview")]);
  const free = () => db.query("update public.connectors set status = 'available' where charger_id = $1", [sid("m3")]);
  const take = async () => (await db.query("select params from public.hub_take_commands('SAMPLE-LV-AC3') where kind = 'start'")).rows[0]?.params;
  const sess = (id) => one("service", "select ocpp_transaction_id t, meter_start_wh m, price_per_kwh p, gst_rate g, status, stop_reason, kwh, cost from public.sessions where id = $1", [id]);
  // 1. a kWh charge: stop at the kWh asked for; stopped by the hub on its stop point
  await free();
  let [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', 2, null) id", [sid("m3")]);
  eq(Number((await take()).stop_kwh), 2, "stop point of a 2 kWh charge:");
  await tick();
  let s = await sess(id);
  await db.query("select public.hub_session_stop('SAMPLE-LV-AC3', $1, $2, now(), 'target')", [s.t, Number(s.m) + 2000]);
  s = await sess(id);
  eq([s.status, s.stop_reason, Number(s.kwh)], ["finished", "paid_used", 2], "hub's target stop:");
  // 2. a ₹ charge: stop at what the money set aside buys; the car became full
  await free();
  [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', null, 100) id", [sid("m3")]);
  const params = await take();
  await tick();
  s = await sess(id);
  eq(Number(params.stop_kwh), Math.round((100 / (Number(s.p) * (1 + Number(s.g) / 100))) * 1000) / 1000, "stop point of a ₹100 charge:");
  await db.query("select public.hub_session_stop('SAMPLE-LV-AC3', $1, $2, now(), 'full')", [s.t, Number(s.m) + 1500]);
  eq((await sess(id)).stop_reason, "full", "car full:");
  // 3. no energy after the start: nothing taken
  await free();
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', 1, null) id", [sid("m3")]);
  await tick();
  s = await sess(id);
  await db.query("select public.hub_session_stop('SAMPLE-LV-AC3', $1, $2, now(), 'no_start')", [s.t, Number(s.m)]);
  s = await sess(id);
  eq([s.stop_reason, Number(s.cost)], ["no_start", 0], "never started:");
  eq(Number((await one("rahul", "select balance from public.my_wallet")).balance), before, "nothing taken:");
  await db.query("update public.sites set test_mode = true where id = $1", [site("lakeview")]);
});
await check("a charger silent for 2 hours during a charge: the charge is billed by its last reading", async () => {
  await db.query("update public.connectors set status = 'available' where charger_id = $1", [sid("m3")]);
  const [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', 5, null) id", [sid("m3")]);
  await tick();
  const s = await one("service", "select ocpp_transaction_id t, meter_start_wh m from public.sessions where id = $1", [id]);
  await db.query("select public.hub_sample('SAMPLE-LV-AC3', $1, now(), $2, 7.2, null)", [s.t, Number(s.m) + 1234]);
  // silent for 1 hour: still waiting for the charger's own record
  await db.query("update public.chargers set last_heard_at = now() - interval '1 hour' where id = $1", [sid("m3")]);
  await db.query("update public.sessions set connection_lost = true where id = $1", [id]);
  await db.query("select private.settle_due()");
  eq((await one("service", "select status from public.sessions where id = $1", [id])).status, "charging", "after 1 hour:");
  await db.query("update public.chargers set last_heard_at = now() - interval '3 hours' where id = $1", [sid("m3")]);
  await db.query("select private.settle_due()");
  const f = await one("service", "select status, stop_reason, kwh, settled_at is not null settled from public.sessions where id = $1", [id]);
  eq([f.status, f.stop_reason, Number(f.kwh), f.settled], ["finished", "power", 1.234, true], "after 3 hours:");
  await db.query("update public.chargers set last_heard_at = now() where id = $1", [sid("m3")]);
});
await check("the owner says whether a site is registered for GST: not registered means no GST", async () => {
  await refused("rahul", "select public.set_site_gst($1, null)", [site("lakeview")], "owner or manager");
  await refused("sanjay", "select public.set_site_gst($1, 'ABC')", [site("lakeview")], "GST number");
  await keep("sanjay", "select public.set_site_gst($1, null)", [site("lakeview")]);
  eq(await one("service", "select gst_rate::float g, seller_gstin from public.sites where id = $1", [site("lakeview")]), { g: 0, seller_gstin: null }, "not registered:");
  eq(Number((await db.query("select private.quote($1, $2) ->> 'gst_rate' g", [sid("m3"), sid("rahul")])).rows[0].g), 0, "quote:");
  await keep("sanjay", "select public.set_site_gst($1, '33aaaaa0000a1z5')", [site("lakeview")]);
  eq(await one("service", "select gst_rate::float g, seller_gstin from public.sites where id = $1", [site("lakeview")]), { g: 18, seller_gstin: "33AAAAA0000A1Z5" }, "registered:");
});
await check("the pretend charger never runs past the stop point", async () => {
  await db.query("update public.connectors set status = 'available' where charger_id = $1", [sid("m3")]);
  const [{ id }] = await keep("rahul", "select public.start_charge($1, 1::smallint, null, 'wallet', 1, null) id", [sid("m3")]);
  await tick();
  // an hour of pretend charging at 17.6 kW would be 17.6 kWh
  await db.query("update public.session_samples set at = at - interval '1 hour' where session_id = $1", [id]);
  await tick();
  await tick();
  const f = await one("service", "select status, kwh from public.sessions where id = $1", [id]);
  eq([f.status, Number(f.kwh)], ["finished", 1], "stopped on 1 kWh:");
});
await check("a charge cannot be paid by UPI or card any more, only from the wallet", async () => {
  await refused("rahul", "select public.new_payment('charge', 150, $1)", [sid("m1")], "wallet");
  await db.query("update public.sites set test_mode = false where id = $1", [site("lakeview")]);
  await refused("rahul", "select public.start_charge($1, 1::smallint, null, 'upi', null, 100)", [sid("m2")], "wallet");
  await db.query("update public.sites set test_mode = true where id = $1", [site("lakeview")]);
});
await check("a charge paid by UPI before the change that never started goes into the wallet, once", async () => {
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  const [{ p }] = (await db.query("insert into public.payments (user_id, purpose, amount, charger_id, status, paid_at) values ($1, 'charge', 150, $2, 'paid', now() - interval '3 hours') returning id p", [sid("rahul"), sid("m1")])).rows;
  await db.query("select private.send_refunds()");
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before + 150));
  eq(await count("service", "select * from public.refunds where payment_id = $1", [p]), 0, "nothing back to the bank:");
  await db.query("select private.send_refunds()"); // a second run adds nothing
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before + 150));
});
await check("money taken out of the wallet goes back to the top-up, and returns to the wallet if the bank refuses it", async () => {
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  await keep("rahul", "select public.withdraw(100)");
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before - 100));
  const r = await one("service", "select id, amount, status from public.refunds where user_id = $1 and reason = 'Taken out of the wallet' order by created_at desc limit 1", [sid("rahul")]);
  eq([Number(r.amount), r.status], [100, "pending"]);
  await db.query("select public.refund_done($1, 'cf_x', null, false)", [r.id]);
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before), "back in the wallet:");
  await refused("rahul", "select public.withdraw(100000)", [], "More than");
});
await check("AutoPay tops a low wallet up once, with the amounts the driver chose", async () => {
  await keep("rahul", "select public.set_autopay(10000, 500)").catch(() => null);
  await refused("rahul", "select public.set_autopay(100, 50000)", [], "AutoPay adds");
  await keep("rahul", "select public.set_autopay(200, 500)");
  const w = await one("rahul", "select autopay, autopay_below, autopay_topup from public.my_wallet");
  eq([w.autopay, Number(w.autopay_below), Number(w.autopay_topup)], ["pending", 200, 500]);
  // approved in the UPI app (the payments function does this), and the wallet runs low
  await db.query("update public.mandates set status = 'active' where user_id = $1", [sid("rahul")]);
  await db.query("update public.mandates set below_amount = 100000 where user_id = $1", [sid("rahul")]);
  await db.query("update public.settings set max_wallet = 1000000");
  await db.query("select private.autopay_due()");
  await db.query("select private.autopay_due()");
  eq(await count("service", "select * from public.payments where user_id = $1 and method = 'autopay' and purpose = 'topup' and amount = 500", [sid("rahul")]), 1);
  await db.query("update public.settings set max_wallet = 10000");
  await keep("rahul", "select public.stop_autopay()");
  eq((await one("rahul", "select autopay from public.my_wallet")).autopay, null);
  await db.query("delete from public.payments where user_id = $1 and method = 'autopay'", [sid("rahul")]);
});
await check("a car left plugged in after charging: its driver is told after 10 minutes, the site's team after 20, once each", async () => {
  // rahul's charge on Lakeview AC 3 ended above; the car stays plugged in
  await db.query("select public.hub_status('SAMPLE-LV-AC3', 1::smallint, 'finishing')");
  const told = (k) => count("service", "select * from public.notifications where kind = $1 and data->>'charger' = $2", [k, sid("m3")]);
  await db.query("select private.idle_cars()");
  eq(await told("car_idle"), 0, "too soon:");
  await db.query("update public.connectors set status_since = now() - interval '11 minutes' where charger_id = $1 and number = 1", [sid("m3")]);
  await db.query("select private.idle_cars()");
  eq((await one("service", "select user_id from public.notifications where kind = 'car_idle' and data->>'charger' = $1", [sid("m3")])).user_id, sid("rahul"));
  eq(await told("car_idle_site"), 0, "the team, too soon:");
  await db.query("update public.connectors set status_since = now() - interval '21 minutes' where charger_id = $1 and number = 1", [sid("m3")]);
  await db.query("select private.idle_cars()");
  await db.query("select private.idle_cars()");
  eq(await told("car_idle"), 1, "driver once:");
  const team = await rows("service", "select user_id from public.notifications where kind = 'car_idle_site' and data->>'charger' = $1", [sid("m3")]);
  eq(team.length > 0 && team.some((t) => t.user_id === sid("sanjay")), true, "the owner:");
  // unplugged: the reminders start again next time
  await db.query("select public.hub_status('SAMPLE-LV-AC3', 1::smallint, 'available')");
  eq(Number((await one("service", "select idle_told from public.connectors where charger_id = $1 and number = 1", [sid("m3")])).idle_told), 0);
  await refused("rahul", "select private.idle_cars()", [], "permission denied");
});
await check("only the payments function marks payments and refunds", async () => {
  const [{ p }] = await keep("rahul", "select public.new_payment('topup', 200) p");
  for (const sql of [
    "select public.payment_paid($1, 'x', 'upi', null, 'evt_x', '{}')",
    "select public.payment_ordered($1, 'x', true)",
    "select public.payment_failed($1, 'evt_y', '{}')",
  ])
    await refused("rahul", sql, [p], "permission denied");
  await refused("rahul", "select * from public.refunds_to_send(5)", [], "permission denied");
  await refused("rahul", "select public.refund_sent(gen_random_uuid(), 'x')", [], "permission denied");
  await refused("rahul", "select private.send_refunds()", [], "permission denied");
  await refused("anon", "select * from public.my_unused_payment($1)", [sid("m1")], "permission denied");
  await refused("anon", "select public.set_autopay(200, 500)", [], "permission denied");
});
await check("a top-up adds to the wallet once, however often Cashfree says so", async () => {
  const before = Number((await one("rahul", "select balance from public.my_wallet")).balance);
  const [{ p }] = await keep("rahul", "select public.new_payment('topup', 200) p");
  await db.query("select public.payment_ordered($1::uuid, $2, true)", [p, p]);
  await db.query("select public.payment_paid($1, 'pay_t3', 'upi', 'UTR3', 'evt_t3', '{}')", [p]);
  await db.query("select public.payment_paid($1, 'pay_t3', 'upi', 'UTR3', 'evt_t3', '{}')", [p]);
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before + 200));
  const [{ q }] = await keep("rahul", "select public.new_payment('topup', 300) q");
  await db.query("select public.payment_failed($1, 'evt_t4', '{}')", [q]);
  eq((await one("rahul", "select status from public.payments where id = $1", [q])).status, "failed");
  eq(paise((await one("rahul", "select balance from public.my_wallet")).balance), paise(before + 200), "a failed payment adds nothing:");
});
await check("a start the charger refuses ends the charge and gives the money back", async () => {
  const [{ id }] = await keep("fathima", "select public.start_charge($1, 1::smallint, null, 'wallet', null, 50) id", [sid("m4")]).catch(() => [{ id: null }]);
  if (id) throw new Error("started on a faulted charger");
  await refused("fathima", "select public.start_charge($1, 1::smallint, null, 'wallet', null, 50)", [sid("m4")], "fault");
});

// ─────────────────────────────────────────────────────────────────────────────
group("What the app reads for a driver");
await check("a charger's booked times say when, never who", async () => {
  const seen = await as(db, "test", "select * from public.charger_taken($1)", [sid("m1")]);
  eq(seen.rows.length > 0, true);
  eq(seen.rows.every((r) => r.mine === false), true);
  eq(Object.keys(seen.rows[0]).sort(), ["ends_at", "kept_by_site", "mine", "starts_at"]);
  const own = await as(db, "rahul", "select bool_or(mine) m from public.charger_taken($1)", [sid("m1")]);
  eq(own.rows[0].m, true);
  await refused("anon", "select * from public.charger_taken($1)", [sid("m1")], "permission denied");
});
await check("a site's reviews show the first name only", async () => {
  const r = await as(db, "anon", "select * from public.site_reviews($1)", [site("lakeview")]);
  eq(r.rows.length > 0, true);
  eq(r.rows.every((x) => !/\s|\d{5}/.test(x.name)), true);
  eq(Object.keys(r.rows[0]).sort(), ["created_at", "name", "reply", "stars", "text"]);
});

// ─────────────────────────────────────────────────────────────────────────────
group("What the management screens read");
await check("each person's seats: role, store or flat, and chargers", async () => {
  const owner = await rows("sanjay", "select s.name, m.role, m.chargers from public.my_seats() m join public.sites s on s.id = m.site_id");
  eq(owner.map((r) => `${r.name}:${r.role}`), ["Lakeview Mall:owner", "Marina Heights Apartments:owner", "Palm Court Hotel:owner", "WayTara Office (sample):viewer"]);
  eq(owner.every((r) => r.chargers === null), true);
  const ravi = await one("ravi", "select role, chargers from public.my_seats()");
  eq(ravi.role, "operator");
  eq([...ravi.chargers].sort(), [sid("m1"), sid("m2"), sid("m3")].sort());
  const divya = await one("divya", "select role, unit_id, chargers from public.my_seats()");
  eq([divya.role, divya.unit_id], ["unit_admin", sid("u-cafe")]);
  eq(divya.chargers.length > 0, true);
  eq(await count("test", "select * from public.my_seats()"), 0);
  await refused("anon", "select * from public.my_seats()", [], "permission denied");
});
await check("ratings for the team: first names, only their chargers, not for store admins", async () => {
  const all = await rows("kavya", "select * from public.team_reviews($1)", [site("lakeview")]);
  eq(all.length > 0, true);
  eq(all.every((r) => !/\s|\d{5}/.test(r.name)), true);
  const mine = await rows("ravi", "select charger_id from public.team_reviews($1)", [site("lakeview")]);
  eq(mine.every((r) => [sid("m1"), sid("m2"), sid("m3")].includes(r.charger_id)), true);
  eq(await count("divya", "select * from public.team_reviews($1)", [site("lakeview")]), 0);
  eq(await count("kavya", "select * from public.team_reviews($1)", [site("marina")]), 0);
});
await check("an operator restarts their own charger, once; a viewer and other operators cannot", async () => {
  await keep("ravi", "select public.restart_charger($1)", [sid("m1")]);
  await refused("ravi", "select public.restart_charger($1)", [sid("m1")], "a moment ago");
  await refused("ravi", "select public.restart_charger($1)", [sid("m4")], "not given to you");
  await refused("deepa", "select public.restart_charger($1)", [sid("m2")], "not given to you");
  await db.query("delete from public.charger_commands where kind = 'restart'");
});
await check("the team checks a charger's connection, once in 20 seconds; drivers cannot", async () => {
  await keep("ravi", "select public.check_charger($1)", [sid("m1")]);
  await refused("ravi", "select public.check_charger($1)", [sid("m1")], "on its way");
  await refused("ravi", "select public.check_charger($1)", [sid("m4")], "not given to you");
  await refused("test", "select public.check_charger($1)", [sid("m1")], "not given to you");
  eq(Number((await db.query("select count(*) n from public.charger_commands where kind = 'check' and connector_no = 1")).rows[0].n), 1);
  await db.query("delete from public.charger_commands where kind = 'check'");
});
await check("the hub's own sign-in calls only the hub functions", async () => {
  const q = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  eq(await q("select has_function_privilege('charge_hub', 'public.hub_take_commands(text)', 'execute')"), true);
  eq(await q("select has_function_privilege('charge_hub', 'public.hub_session_start(text,smallint,integer,bigint,text,timestamptz)', 'execute')"), true);
  eq(await q("select has_function_privilege('charge_hub', 'public.hub_open_transactions(text)', 'execute')"), true);
  eq(await q("select has_function_privilege('authenticated', 'public.hub_open_transactions(text)', 'execute')"), false);
  eq(Array.isArray(await q("select public.hub_open_transactions('SAMPLE-WT-AC')")), true, "running charges come back as a list");
  eq(await q("select has_table_privilege('charge_hub', 'public.sessions', 'select')"), false);
  eq(await q("select has_table_privilege('charge_hub', 'public.profiles', 'select')"), false);
  eq(await q("select bool_or(has_function_privilege('charge_hub', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname in ('start_charge', 'stop_charge', 'check_charger')"), false);
});
await check("the driver map lists only chargers the person may charge at", async () => {
  // Sanjay owns Lakeview, Marina and Palm Court and is on WayTara Office's team: there he may charge at all the chargers,
  // private ones included; anywhere else only at public ones and where his number is listed
  const runs = await count("sanjay", "select id from public.chargers where retired_at is null");
  const map = await count("sanjay", "select public.my_driver_chargers()");
  eq(map, runs, "his driver map is the chargers he runs:");
  const stray = (
    await db.query(
      `select c.name from public.chargers c join auth.users u on u.phone = '919999900010'
        where c.id in (select x from unnest($1::uuid[]) x) and not c.is_public
          and not exists (select 1 from public.access_entries e where e.phone = '+919999900010' and e.removed_at is null and e.site_id = c.site_id)
          and not exists (select 1 from public.sites s join public.customer_owners o on o.customer_id = s.customer_id
                           where s.id = c.site_id and o.phone = '+919999900010')
          and not exists (select 1 from public.site_members m where m.site_id = c.site_id and m.phone = '+919999900010' and m.active)`,
      [(await rows("sanjay", "select public.my_driver_chargers() as id")).map((r) => r.id)],
    )
  ).rows;
  eq(stray.length, 0, "no private charger he is not listed for");
  eq((await count("test", "select public.my_driver_chargers()")) > 0, true, "a driver sees public chargers");
  await refused("anon", "select public.my_driver_chargers()", [], "permission denied");
});
await check("charges show the offer they used", async () => {
  const r = await one("kavya", "select count(*) filter (where offer_id is not null)::int n from public.site_sessions where site_id = $1", [site("lakeview")]);
  eq(r.n > 0, true);
});

// ─────────────────────────────────────────────────────────────────────────────
await check("sample sites are only for test accounts and staff: not for visitors or real drivers", async () => {
  const ea = "select id from public.chargers where site_id = $1";
  const at = [sid("tn:ch-ea")]; // Express Avenue Mall, a Tamil Nadu sample site
  eq(await count("anon", ea, at), 0, "visitor:");
  eq(await count("priyan", ea, at), 0, "a real driver:");
  await db.query("update public.profiles set is_sample = true where id = $1", [sid("priyan")]);
  eq((await count("priyan", ea, at)) > 0, true, "a test account sees it");
  await db.query("update public.profiles set is_sample = false where id = $1", [sid("priyan")]);
});
await check("the sample hub keeps a pretend car plugged in at free sample chargers, and never touches a real charger", async () => {
  await asSample(true);
  await tick();
  const q = async (code) => (await db.query("select c.status, bool_and(co.plugged) plugged from public.chargers c join public.connectors co on co.charger_id = c.id where c.code = $1 group by 1", [code])).rows[0];
  eq(await q("420102"), { status: "preparing", plugged: true }, "SAMPLE-MH-BAY2 (on the hub's list):");
  eq(await q("410102"), { status: "available", plugged: false }, "SAMPLE-LV-DC2 (not on it):");
  eq((await db.query("select count(*)::int n from public.chargers c join public.connectors co on co.charger_id = c.id where c.ocpp_id not like 'SAMPLE-%' and co.plugged")).rows[0].n, 0, "real chargers plugged:");
});

group("One phone at a time");
await check("signing in on a new phone ends the old phone's sign-in, and leaves the website's alone", async () => {
  const u = sid("rahul");
  const [old, web, now] = (await db.query("insert into auth.sessions (user_id) values ($1), ($1), ($1) returning id", [u])).rows.map((r) => r.id);
  const claim = async (session) => {
    await db.exec("begin");
    try {
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u, role: "authenticated", session_id: session })]);
      await db.exec("set local role authenticated");
      await db.query("select public.claim_phone('Test phone')");
      await db.exec("commit");
    } catch (e) {
      await db.exec("rollback");
      throw e;
    }
  };
  await claim(old);
  await claim(old);
  const left = async () => (await db.query("select id from auth.sessions where user_id = $1", [u])).rows.map((r) => r.id).sort();
  eq(await left(), [old, web, now].sort(), "the same phone again changes nothing:");
  await claim(now);
  eq(await left(), [web, now].sort(), "after the new phone:");
  await db.query("delete from auth.sessions where user_id = $1", [u]);
  await db.query("delete from private.phone_sign_ins where user_id = $1", [u]);
});
await check("a phone sign-in needs a signed-in session, and nobody reads the list of phones", async () => {
  await refused("rahul", "select public.claim_phone('x')", [], "sign in first");
  await refused("anon", "select public.claim_phone('x')", []);
  await refused("rahul", "select * from private.phone_sign_ins", []);
});

group("Push notifications");
await check("new notifications and the running charge's live card go to the phone, once each, and only changes", async () => {
  const u = sid("rahul");
  const q = (sql, p) => db.query(sql, p);
  await q("insert into public.push_tokens (user_id, platform, token) values ($1, 'android', 'ExponentPushToken[t-phone]'), ($1, 'web', 'web-t')", [u]);
  const [{ id: notice }] = (await q("insert into public.notifications (user_id, kind, title, body) values ($1, 'charge_finished', 'Charging finished', '4.3 kWh') returning id", [u])).rows;
  const [{ id: se }] = (await q("insert into public.sessions (charger_id, connector_no, user_id, status, pay_method, price_per_kwh, prepaid, kwh, power_kw, started_at) values ($1, 9, $2, 'charging', 'upi', 17, 170, 4.25, 7.2, now()) returning id", [sid("m1"), u])).rows;
  // other tests leave notifications for rahul too: only this one and this charge are looked at
  const due = async () => (await q("select private.push_due(true) m")).rows[0].m.filter((m) => m.data.notice === notice || m.data.live?.session === se);
  const first = await due();
  eq(first.map((m) => m.to), ["ExponentPushToken[t-phone]", "ExponentPushToken[t-phone]"], "one notice and one live update, to the phone only:");
  eq([first[0].title, first[0].channelId, first[0].data.notice], ["Charging finished", "charging", notice]);
  eq([first[1].title, first[1].data.live.session, first[1].data.live.kwh, first[1].data.live.target, first[1].data.live.kw], [undefined, se, 4.25, 10, 7.2]);
  eq((await due()).length, 0, "nothing new:");
  await q("update public.sessions set kwh = 5 where id = $1", [se]);
  eq((await due()).map((m) => m.data.live.kwh), [5], "after more kWh:");
  await q("update public.sessions set status = 'finished', ended_at = now() where id = $1", [se]);
  eq((await due()).map((m) => [m.data.live.session, m.data.live.end]), [[se, true]], "the end:");
  eq((await due()).length, 0, "after the end:");
  await q("delete from public.sessions where id = $1", [se]);
  await q("delete from public.notifications where id = $1", [notice]);
});
await check("a new phone replaces the old phone's address, sign-out forgets it, and nobody else may send or read", async () => {
  await keep("rahul", "select public.register_push('ExponentPushToken[t-new]', 'android')");
  const mine = async () => (await db.query("select token from public.push_tokens where user_id = $1 order by token", [sid("rahul")])).rows.map((r) => r.token);
  eq(await mine(), ["ExponentPushToken[t-new]", "web-t"], "the old phone is gone, the browser stays:");
  await keep("rahul", "select public.forget_push('ExponentPushToken[t-new]')");
  await keep("fathima", "select public.forget_push('web-t')");
  eq(await mine(), ["web-t"], "only the owner forgets an address:");
  await refused("rahul", "select private.push_due(false)", []);
  await refused("anon", "select public.register_push('x', 'android')", []);
  await refused("rahul", "select * from private.push_live", []);
  await db.query("delete from public.push_tokens where user_id = $1", [sid("rahul")]);
});

group("Notify me and minutes until free");
await check("a driver can ask to be told about a charger they may see, and only they see their asks", async () => {
  await asSample(false);
  eq((await keep("rahul", "select public.watch_charger($1) r", [sid("m1")]))[0].r, true, "turned on:");
  eq((await rows("rahul", "select * from public.my_watches() w")).map((r) => r.w), [sid("m1")], "rahul's asks:");
  eq(await count("fathima", "select * from public.my_watches()"), 0, "fathima sees none of rahul's:");
  eq(await count("fathima", "select * from public.charger_watches"), 0, "nor in the table:");
  await refused("anon", "select public.watch_charger($1)", [sid("m1")], "permission denied");
  await refused("rahul", "insert into public.charger_watches (user_id, charger_id) values ($1, $2)", [sid("rahul"), sid("m2")], "permission denied");
  eq((await keep("rahul", "select public.watch_charger($1, false) r", [sid("m1")]))[0].r, false, "turned off:");
  eq(await count("rahul", "select * from public.my_watches()"), 0, "none left:");
});
await check("when the charger is available again everyone who asked gets one notification, and the asks end", async () => {
  const q = (sql, p) => db.query(sql, p);
  await q("update public.chargers set status = 'charging' where id = $1", [sid("m1")]);
  await keep("rahul", "select public.watch_charger($1)", [sid("m1")]);
  const told = async () => Number((await q("select count(*) n from public.notifications where user_id = $1 and kind = 'charger_free' and data->>'charger' = $2", [sid("rahul"), sid("m1")])).rows[0].n);
  await q("update public.chargers set status = 'finishing' where id = $1", [sid("m1")]);
  eq(await told(), 0, "not yet free:");
  await q("update public.chargers set status = 'available' where id = $1", [sid("m1")]);
  eq(await told(), 1, "told once:");
  eq(Number((await q("select count(*) n from public.charger_watches where charger_id = $1", [sid("m1")])).rows[0].n), 0, "asks gone:");
  await q("update public.chargers set status = 'charging' where id = $1", [sid("m1")]);
  await q("update public.chargers set status = 'available' where id = $1", [sid("m1")]);
  eq(await told(), 1, "not told again without a new ask:");
  // maintenance: told when the site ends it
  await q("update public.chargers set down = 'maintenance' where id = $1", [sid("m1")]);
  await keep("rahul", "select public.watch_charger($1)", [sid("m1")]);
  await q("update public.chargers set down = null where id = $1", [sid("m1")]);
  eq(await told(), 2, "told when maintenance ends:");
  await q("delete from public.notifications where user_id = $1 and kind = 'charger_free'", [sid("rahul")]);
});
await check("anyone who may see a charger in use gets about how many minutes until it is free, never who charges", async () => {
  const q = (sql, p) => db.query(sql, p);
  await asSample(false);
  // the sample world has charges running here already: set aside while this one is looked at
  const others = (await q("update public.sessions set status = 'stopping' where charger_id = $1 and status in ('starting', 'charging') returning id", [sid("m1")])).rows.map((r) => r.id);
  const [{ id: se }] = (await q("insert into public.sessions (charger_id, connector_no, user_id, status, pay_method, price_per_kwh, prepaid, target_kwh, kwh, power_kw, started_at) values ($1, 9, $2, 'charging', 'upi', 17, 170, 10, 4, 7.2, now()) returning id", [sid("m1"), sid("rahul")])).rows;
  const mins = async (who) => (await rows(who, "select * from public.chargers_free_in()")).filter((r) => r.charger_id === sid("m1")).map((r) => r.minutes);
  eq(await mins("anon"), [50], "6 kWh left at 7.2 kW, for a visitor:");
  eq(await mins("fathima"), [50], "for another driver:");
  eq(Object.keys((await rows("anon", "select * from public.chargers_free_in()"))[0] ?? {}).sort(), ["charger_id", "minutes"], "only the charger and the minutes:");
  await q("delete from public.sessions where id = $1", [se]);
  eq(await mins("anon"), [], "nothing once no charge runs:");
  await q("update public.sessions set status = 'charging' where id = any($1::uuid[])", [others]);
});

await check("in the sample world a pretend car plugged in shows minutes until free (5 to 120), only to those who see samples", async () => {
  await asSample(true);
  await tick();
  const [{ id }] = (await db.query("select id from public.chargers where ocpp_id = 'SAMPLE-TN-CH-EA-1'")).rows;
  const m = (await rows("test", "select * from public.chargers_free_in()")).find((r) => r.charger_id === id)?.minutes;
  if (!(m >= 5 && m <= 120)) throw new Error(`minutes were ${m}`);
  eq((await rows("anon", "select * from public.chargers_free_in()")).some((r) => r.charger_id === id), false, "a visitor does not see the sample world:");
  await asSample(false);
});

group("Removing the sample data");
await check("leaves nothing behind", async () => {
  await asSample(true);
  await db.query("delete from public.customers where name = 'Test Hospital'").catch(() => {});
  await db.exec("set charge.allow_delete = 'on'; delete from public.customers where name = 'Test Hospital'; reset charge.allow_delete;");
  await run(db, join(root, "seed", "remove-sample.sql"));
  const r = await db.query((await import("node:fs")).readFileSync(join(root, "seed", "check-sample.sql"), "utf8"));
  const left = r.rows.filter((x) => Number(x.left) !== 0);
  eq(left, []);
  for (const t of ["sites", "chargers", "sessions", "access_entries", "units", "site_members", "offers", "bills", "payouts", "profiles", "wallet_entries", "notifications", "reviews", "reports"]) {
    eq(Number((await db.query(`select count(*) n from public.${t}`)).rows[0].n), 0, `${t}:`);
  }
});

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
