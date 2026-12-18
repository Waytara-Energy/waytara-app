// Back to the old pages in this browser (see /new).
export function GET() {
  return new Response(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store", "Set-Cookie": "wt_new=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly" } });
}
