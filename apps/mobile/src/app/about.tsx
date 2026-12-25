import { Linking, View } from "react-native";
import Constants from "expo-constants";
import { Building2, Globe, Mail, MapPin, Phone, ShieldCheck } from "lucide-react-native";
import { CONTACT } from "@/data/contact";
import { Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** The app's version, and who makes it and where they are. */
export default function About() {
  const version = Constants.expoConfig?.version ?? "";
  const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber;
  return (
    <Page title="About">
      <View style={{ alignItems: "center", gap: space.xs, paddingVertical: space.l }}>
        <T s="title2">WayTara Charge</T>
        <T s="footnote" c={color.text2}>
          Version {version}
          {build ? ` (${build})` : ""}
        </T>
      </View>
      <Group title="Made by">
        <Row icon={Building2} title={CONTACT.company} sub="EV charging, solar and energy storage" />
        <Row icon={MapPin} title="Office" sub={CONTACT.address} />
        <Row icon={Globe} title="Website" sub="waytaraenergy.com" onPress={() => void Linking.openURL("https://waytaraenergy.com")} />
      </Group>
      <Group title="Contact">
        <Row icon={Phone} title="Office" sub={`${CONTACT.phone}, ${CONTACT.hours}`} onPress={() => void Linking.openURL(CONTACT.phoneHref)} />
        <Row icon={Mail} title="E-mail" sub={CONTACT.email} onPress={() => void Linking.openURL(CONTACT.emailHref)} />
        <Row icon={ShieldCheck} title="Grievance Officer" sub={`${CONTACT.grievanceName} · ${CONTACT.grievance}`} onPress={() => void Linking.openURL(`mailto:${CONTACT.grievance}`)} />
      </Group>
    </Page>
  );
}
