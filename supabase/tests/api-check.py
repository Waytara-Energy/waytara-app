# Checks the charge database through the public API, as a stranger, a driver and the owner, on the sample data.
# Run ON THE SERVER (it reads the keys from the Supabase containers and never prints them): python3 api-check.py
import base64, hashlib, hmac, json, subprocess, time, urllib.request, sys
env = dict(l.split("=",1) for l in subprocess.check_output(["docker","exec","supabase-envoy-mf5cjgaheyl7cgkz3cvqttuz","env"]).decode().splitlines() if "=" in l)
secret, anon = env["JWT_SECRET"], env["ANON_KEY"]
B = "https://supabase.waytaraenergy.com"
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(sub, phone):
    h = b64(json.dumps({"alg":"HS256","typ":"JWT"}).encode())
    p = b64(json.dumps({"sub":sub,"role":"authenticated","aud":"authenticated","phone":phone,"exp":int(time.time())+600,"iat":int(time.time())}).encode())
    s = b64(hmac.new(secret.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest())
    return f"{h}.{p}.{s}"
def psql(q): return subprocess.check_output(["docker","exec","-i","supabase-db-mf5cjgaheyl7cgkz3cvqttuz","psql","-U","postgres","-d","postgres","-At","-c",q]).decode().strip()
def call(path, token=None, body=None):
    h = {"apikey": anon, "Content-Type": "application/json", "User-Agent": "waytara-api-check"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or "null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or "null")
ok = bad = 0
def check(name, cond):
    global ok, bad
    ok, bad = (ok+1, bad) if cond else (ok, bad+1)
    print(("  ok   " if cond else "  FAIL ") + name)
who = lambda ph: psql(f"select id from auth.users where phone='91{ph}'")
print("Stranger (not signed in)")
s, d = call("/rest/v1/chargers?select=code"); check(f"sees the public chargers ({len(d)})", s == 200 and len(d) > 0)
s, d = call("/rest/v1/sessions?select=id"); check(f"is refused the charges ({s})", (s == 200 and d == []) or s in (401, 403))
s, d = call("/rest/v1/profiles?select=id"); check(f"is refused the people ({s})", (s == 200 and d == []) or s in (401, 403))
s, d = call("/rest/v1/rpc/chargers_near", None, {"p_lat": 13.0, "p_lng": 80.2}); check("can search chargers near a place", s == 200)
s, d = call("/rest/v1/rpc/start_charge", None, {}); check("cannot start a charge", s in (401, 403, 404))
s, d = call("/auth/v1/signup", None, {"phone": "+919999912345", "password": "x-Long-enough-1"}); check(f"cannot sign up ({s})", s in (400, 403, 422))
drv = jwt(who("9999900001"), "919999900001")
print("Driver 99999 00001")
s, d = call("/rest/v1/sessions?select=id,user_id", drv); check(f"sees only own charges ({len(d)})", s == 200 and all(r["user_id"] == who("9999900001") for r in d))
s, d = call("/rest/v1/my_wallet?select=*", drv); check("sees own wallet", s == 200 and len(d) == 1)
s, d = call("/rest/v1/site_people?select=*", drv); check("sees no management lists", s == 200 and d == [] or s in (401,403))
s, d = call("/rest/v1/rpc/staff_set_owner", drv, {"p_customer": "00000000-0000-0000-0000-000000000000", "p_phone": "9999900001", "p_name": "x"}); check("cannot make anyone an owner", s >= 400)
s, d = call("/rest/v1/rpc/hub_heartbeat", drv, {"p_code": "x"}); check("cannot act as the hub", s >= 400)
own = jwt(who("9999900010"), "919999900010")
print("Owner 99999 00010 (Lakeview, Marina, Palm)")
s, d = call("/rest/v1/site_people?select=site_id", own); check(f"sees the people on the lists ({len(d)})", s == 200 and len(d) > 0)
s, d = call("/rest/v1/site_team?select=*", own); check(f"sees the team ({len(d)})", s == 200 and len(d) > 0)
s, d = call("/rest/v1/rpc/save_team_member", own, {"p_site": psql("select id from sites where name ilike 'Lakeview%'"), "p_id": None, "p_phone": "9840011999", "p_name": "X", "p_role": "owner"}); check("cannot make another owner", s >= 400)
print("Live charging (pretend hub, every 30 s)")
a = psql("select coalesce(sum(kwh),0) from sessions where ended_at is null"); time.sleep(65); b = psql("select coalesce(sum(kwh),0) from sessions where ended_at is null")
check(f"live charges move on ({a} -> {b} kWh)", float(b) != float(a))
print(f"\n{ok} passed, {bad} failed")
