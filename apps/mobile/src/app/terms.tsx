import { Linking, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Constants from "expo-constants";
import { Building2, FileText, Map as MapIcon, ReceiptText, ShieldCheck, type LucideIcon } from "lucide-react-native";
import { CONTACT } from "@/data/contact";
import { DOCS, type DocKey } from "@/data/legal";
import { LegalView } from "@/screens/legal";
import { Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const ICON: Record<DocKey, LucideIcon> = { terms: FileText, refunds: ReceiptText, privacy: ShieldCheck, owners: Building2 };
const KEYS = Object.keys(DOCS) as DocKey[];

/** The list of texts, or with ?doc= one of them. */
export default function Terms() {
  const router = useRouter();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const key = KEYS.find((k) => k === doc);
  if (key) return <Reader id={key} />;
  return (
    <Page title="Terms and privacy">
      <Group>
        {KEYS.map((k) => (
          <Row key={k} icon={ICON[k]} title={DOCS[k].title} sub={DOCS[k].sub} onPress={() => router.push(`/terms?doc=${k}`)} />
        ))}
      </Group>
      <Group title="The map">
        <Row icon={MapIcon} title="© OpenStreetMap contributors" sub="Map by OpenFreeMap, © OpenMapTiles" onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright")} />
      </Group>
      <View style={{ marginHorizontal: space.l, gap: space.xs }}>
        <T s="footnote" c={color.text2}>
          {CONTACT.company}
        </T>
        <T s="footnote" c={color.text3}>
          {CONTACT.address}
        </T>
        <T s="footnote" c={color.text3}>
          {`${CONTACT.phone} · ${CONTACT.email}`}
        </T>
        <T s="footnote" c={color.text3}>
          {`Grievance Officer: ${CONTACT.grievance}`}
        </T>
        <T s="footnote" c={color.text3} style={{ marginTop: space.s }}>
          WayTara {Constants.expoConfig?.version}
        </T>
      </View>
    </Page>
  );
}

function Reader({ id }: { id: DocKey }) {
  return <LegalView id={id} />;
}
