import { useLocalSearchParams } from "expo-router";
import { LEGAL_KEYS, LegalView } from "@/screens/legal";

/** charge.waytaraenergy.com/legal/terms, /refunds, /privacy, /owners: open to anyone, signed in or not, to share and to link from the stores. */
export default function LegalPage() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const id = LEGAL_KEYS.find((k) => k === doc) ?? "terms";
  return <LegalView id={id} />;
}

