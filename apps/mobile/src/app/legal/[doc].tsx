import { useLocalSearchParams } from "expo-router";
import { LEGAL_KEYS, LegalView } from "@/screens/legal";

/** charge.waytaraenergy.com/legal/terms, /refunds, /privacy, /owners: open to anyone, signed in or not. ?review=<key>: with advice boxes. */
export default function LegalPage() {
  const { doc, review } = useLocalSearchParams<{ doc?: string; review?: string }>();
  const id = LEGAL_KEYS.find((k) => k === doc) ?? "terms";
  return <LegalView id={id} review={review || undefined} />;
}
