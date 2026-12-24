import { Linking, View } from "react-native";
import { useRouter } from "expo-router";
import { Mail, Phone, Trash2 } from "lucide-react-native";
import { owedOf } from "@/data/autopay";
import { CONTACT } from "@/data/contact";
import { LIVE } from "@/data/live/on";
import { rupees } from "@/data/money";
import { useStore } from "@/data/store";
import { Button } from "@/ui/buttons";
import { Group, Page, Row } from "@/ui/page";
import { useSave } from "@/ui/save";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, radius, space } from "@/ui/tokens";

/** charge.waytaraenergy.com/delete-account, and Profile, Delete account in the app: the steps, what happens to the data, and (signed in)
 *  the button that does it. Open to anyone; Google Play links to it. */
export default function DeleteAccount() {
  const router = useRouter();
  const s = useStore();
  const [busy, save] = useSave();
  const signedIn = s.signedIn;
  const STEPS = signedIn
    ? [
        s.balance > 0 ? `The ${rupees(s.balance)} in your wallet goes back to where you added it from.` : "Your wallet is empty, so nothing needs to go back.",
        "Your bookings, family members and AutoPay are stopped.",
        "Within 30 days we remove your name, number, e-mail, vehicles and your chats with us.",
        "Receipts and payment records stay only as long as the tax rules ask.",
      ]
    : [
        "In the app: open Profile, then Delete account, and press Delete my account.",
        `Without the app: write to ${CONTACT.privacy} from the e-mail on your account, with the mobile number you sign in with.`,
        "Money left in your wallet goes back first. Within 30 days we remove your name, number, e-mail, vehicles and chats.",
        "Receipts and payment records stay only as long as the tax rules ask.",
      ];
  const owed = owedOf(s.balance);
  const remove = () => {
    if (owed) return say(`${rupees(owed)} is still due`, "Add it to your wallet first. Then you can delete your account.");
    sure("Delete your account?", "This cannot be undone. You will be signed out on this phone.", "Delete", () =>
      void save(s.deleteAccount, async () => {
        if (LIVE) say("We have your request", "We delete your account and tell you when it is done.");
        await s.signOut();
        router.dismissTo("/");
      }),
    );
  };
  return (
    <Page title="Delete your account" back="/" foot={signedIn ? <Button title={busy ? "Deleting" : "Delete my account"} icon={Trash2} danger disabled={busy} onPress={remove} /> : undefined}>
      <T s="subhead" c={color.text2} style={{ marginHorizontal: space.l }}>
        {signedIn ? "Here is what happens when you delete your WayTara account:" : "How to delete a WayTara account, and what happens to your data:"}
      </T>
      <View style={{ gap: space.m, marginHorizontal: space.s }}>
        {STEPS.map((p, i) => (
          <View key={p} style={{ flexDirection: "row", gap: space.m, alignItems: "flex-start" }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
              <T s="footnote" style={{ fontFamily: "Poppins_600SemiBold" }}>
                {i + 1}
              </T>
            </View>
            <T s="subhead" style={{ flex: 1, lineHeight: 22 }}>
              {p}
            </T>
          </View>
        ))}
      </View>
      {owed ? (
        <View style={{ padding: space.l, borderRadius: radius.inner, backgroundColor: color.amberFill }}>
          <T s="footnote">{`${rupees(owed)} is still due. Add it to your wallet before deleting your account.`}</T>
        </View>
      ) : null}
      {signedIn ? null : (
        <Group>
          <Row icon={Mail} title="E-mail us" sub={CONTACT.privacy} onPress={() => void Linking.openURL(`mailto:${CONTACT.privacy}?subject=Delete%20my%20WayTara%20account`)} />
          <Row icon={Phone} title="Call us" sub={`${CONTACT.phone}, ${CONTACT.hours}`} onPress={() => void Linking.openURL(CONTACT.phoneHref)} />
        </Group>
      )}
    </Page>
  );
}
