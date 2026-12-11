import type { Metadata } from "next";
import Link from "next/link";
import { Frame, Note } from "@/components/charge/driver/shared";

// An old pass link (WhatsApp / QR invite). Passes are replaced by sign-in with the phone number the site registered: the link only says so.
export const metadata: Metadata = { title: "EV charging" };

export default function OldPassLink() {
  return (
    <Frame title="EV charging">
      <Note title="Passes are now your phone number" body="Sign in with the number the site registered for you. To charge, scan the QR on the charger.">
        <Link href="/" className="mt-4 inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 font-medium text-primary-foreground">
          Sign in with my phone
        </Link>
      </Note>
    </Frame>
  );
}
