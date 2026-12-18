import { NextRequest, NextResponse } from "next/server";
import { dbMessage, driverDb, driverToken } from "@/lib/charge/driver";
import { isUuid } from "@/lib/hub";

// What the driver reported to WayTara. GET: the reports with what was written on both sides. POST { problem, text, session?, equipment? }: a new one;
// { write: id, text }: more words; { read: id }: the answer was seen; { close: id }: it is solved.
const signedOut = () => NextResponse.json({ error: "Sign in with your phone number.", signedOut: true }, { status: 401 });
const failed = (error: { code?: string; message?: string } | null, text: string) => {
  const m = dbMessage(error, text);
  return NextResponse.json({ error: m.message, signedOut: m.signedOut }, { status: m.signedOut ? 401 : 409 });
};

async function list(token: string, id: string | null = null) {
  const { data, error } = await driverDb().rpc("charge_reports_mine", { p_token: token });
  return error ? failed(error, "Your reports could not be read right now.") : NextResponse.json({ id, reports: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const token = await driverToken();
  return token ? list(token) : signedOut();
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = await driverToken();
  if (!token) return signedOut();
  const db = driverDb();
  const text = typeof b.text === "string" ? b.text.slice(0, 1001) : "";
  if (isUuid(b.write)) {
    const { error } = await db.rpc("charge_report_write", { p_token: token, p_id: b.write, p_text: text });
    return error ? failed(error, "That could not be sent. Try again.") : list(token, b.write);
  }
  const mark = isUuid(b.close) ? b.close : isUuid(b.read) ? b.read : null;
  if (mark) {
    const { error } = await db.rpc("charge_report_mark", { p_token: token, p_id: mark, p_close: isUuid(b.close) });
    return error ? failed(error, "That could not be saved. Try again.") : list(token, mark);
  }
  if (typeof b.problem !== "string") return NextResponse.json({ error: "Choose what went wrong." }, { status: 400 });
  const { data, error } = await db.rpc("charge_report_create", {
    p_token: token,
    p_problem: b.problem,
    p_text: text,
    ...(isUuid(b.session) ? { p_session: b.session } : {}),
    ...(isUuid(b.equipment) ? { p_equipment: b.equipment } : {}),
  });
  return error ? failed(error, "Your report could not be sent. Try again.") : list(token, (data as unknown as { id: string }).id);
}
