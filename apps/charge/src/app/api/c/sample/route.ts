import { NextRequest, NextResponse } from "next/server";
import { sampleAllowed } from "@/lib/charge/sample-access";
import { sampleScenario, setSample } from "@/lib/charge/sample";
import { isScenario } from "@/lib/charge/sample-scenarios";

// Sample data on / off (the flask button next to the wallet): staff test numbers only (lib/charge/sample-access.ts). Nothing here reads or
// writes real data: it only sets a cookie on this phone.
export async function GET() {
  return NextResponse.json({ scenario: await sampleScenario(), allowed: await sampleAllowed() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { scenario?: unknown };
  if (!(await sampleAllowed())) return NextResponse.json({ error: "Sample data is for WayTara staff test numbers only." }, { status: 403 });
  if (b.scenario !== null && !isScenario(b.scenario)) return NextResponse.json({ error: "Pick a sample." }, { status: 400 });
  await setSample(b.scenario);
  return NextResponse.json({ ok: true, scenario: b.scenario });
}
