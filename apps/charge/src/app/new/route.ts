// Shows the new site in this browser (rewrites in next.config.ts); /old goes back. Both go away when the new site takes over.
export function GET() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store", "Set-Cookie": `wt_new=1; Path=/; Max-Age=7776000; SameSite=Lax; HttpOnly${secure}` } });
}
