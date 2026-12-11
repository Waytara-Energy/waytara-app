import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, PlugZap } from "lucide-react";
import { Frame } from "@/components/charge/driver/shared";
import { AVAILABILITY_TEXT } from "@/lib/ev";
import { isUuid, siteView } from "@/lib/hub";

// The site's QR (one for the whole site) leads here: its chargers and whether each is free; tapping one opens it.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chargers" };

export default async function SitePage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  if (!isUuid(site)) notFound();
  const s = await siteView(site.toLowerCase());
  if (!s || s.chargers.length === 0) notFound();
  return (
    <Frame title={s.site_name} eyebrow="Pick a charger">
      <div className="mt-5 grid gap-2">
        {s.chargers.map((c) => (
          <Link key={c.id} href={`/c/${c.id}`} className="flex items-center gap-3 rounded-2xl border border-theme-border bg-theme-surface p-4 hover:border-emerald-400">
            <span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
              <PlugZap className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-theme-primary">{c.label}</span>
              <span className="block text-sm text-theme-muted">{AVAILABILITY_TEXT[c.availability]}</span>
            </span>
            <ChevronRight className="size-4 text-theme-muted" />
          </Link>
        ))}
      </div>
    </Frame>
  );
}
