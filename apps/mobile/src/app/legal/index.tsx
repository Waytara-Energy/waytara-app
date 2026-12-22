import { useLocalSearchParams } from "expo-router";
import { LegalView } from "@/screens/legal";

/** charge.waytaraenergy.com/legal: the list of texts. */
export default function LegalIndex() {
  const { review } = useLocalSearchParams<{ review?: string }>();
  return <LegalView id={null} review={review || undefined} />;
}
