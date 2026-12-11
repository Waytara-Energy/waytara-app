import { NextResponse } from "next/server";

// The home-screen app for drivers ("Add to home screen" on the charging site): opens at "My charges".
export function GET() {
  return NextResponse.json(
    {
      name: "WayTara Charge",
      short_name: "Charge",
      description: "Start, stop and pay for EV charging at WayTara chargers.",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#10b981",
      icons: [
        { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
