import { Linking, View } from "react-native";
import { Mail, Phone } from "lucide-react-native";
import { CONTACT } from "@/data/contact";
import { Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** charge.waytaraenergy.com/delete-account: how to delete a WayTara account and what happens to the data. Open to anyone,
 *  signed in or not; Google Play links to it. */
export default function DeleteAccount() {
  const PARTS: { h: string; p: string[] }[] = [
    {
      h: "In the app",
      p: ["Open Profile and press Delete account at the bottom. We delete it and tell you when it is done."],
    },
    {
      h: "Without the app",
      p: [`Write to ${CONTACT.privacy} from the e-mail address on your account, or call ${CONTACT.phone} (${CONTACT.hours}). Give the mobile number you sign in with. We may ask you to confirm it is you.`],
    },
    {
      h: "What happens",
      p: [
        "Money left in your wallet goes back first, to where you added it from. An amount still due under AutoPay has to be paid.",
        "Within 30 days we remove your name, number, e-mail, vehicles, the people on your account and your messages to us.",
        "Bills and payment records stay for as long as the tax rules ask, and are then removed. They are not used for anything else.",
      ],
    },
  ];
  return (
    <Page title="Delete your account" back="/">
      {PARTS.map((x) => (
        <View key={x.h} style={{ paddingHorizontal: space.l, gap: space.s }}>
          <T s="headline" accessibilityRole="header">
            {x.h}
          </T>
          {x.p.map((p) => (
            <T key={p} s="subhead" c={color.text2} style={{ lineHeight: 22 }}>
              {p}
            </T>
          ))}
        </View>
      ))}
      <Group>
        <Row icon={Mail} title="E-mail us" sub={CONTACT.privacy} onPress={() => void Linking.openURL(`mailto:${CONTACT.privacy}?subject=Delete%20my%20WayTara%20account`)} />
        <Row icon={Phone} title="Call us" sub={`${CONTACT.phone}, ${CONTACT.hours}`} onPress={() => void Linking.openURL(CONTACT.phoneHref)} />
      </Group>
      <T s="footnote" c={color.text3} style={{ marginHorizontal: space.l }}>
        {`${CONTACT.company}, ${CONTACT.address}`}
      </T>
    </Page>
  );
}
