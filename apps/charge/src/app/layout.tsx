import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorker } from "@/components/charge/app/use-push";
import { SampleBadge } from "@/components/charge/app/sample-control";

const poppins = Poppins({ weight: ["300", "400", "500", "600", "700"], subsets: ["latin"], display: "swap", variable: "--font-poppins" });

// WayTara Charge (charge.waytaraenergy.com): drivers sign in with their phone number, then start, stop and pay for charging. Private to each
// driver: never indexed, no referrer passed on; its own home-screen app (manifest) opens straight to "My charges".
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_CHARGE_ORIGIN || "https://charge.waytaraenergy.com"),
  applicationName: "WayTara Charge",
  title: { default: "WayTara Charge", template: "%s · WayTara Charge" },
  description: "Start, stop and pay for EV charging at WayTara chargers.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  manifest: "/api/c/manifest",
  appleWebApp: { capable: true, title: "WayTara Charge", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#10b981", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={poppins.variable}>
      <body className={`${poppins.className} min-h-screen bg-theme-bg text-theme-primary antialiased selection:bg-emerald-500 selection:text-white`} suppressHydrationWarning>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
        <ServiceWorker />
        <SampleBadge />
      </body>
    </html>
  );
}
