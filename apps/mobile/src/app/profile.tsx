import { View } from "react-native";
import { useRouter } from "expo-router";
import { Bell, Car, CreditCard, FileText, Gauge, Headset, LogOut, MapPinOff, ReceiptText, LocateOff, Trash2, Users, Wallet, WifiOff } from "lucide-react-native";
import { rupees } from "@/data/money";
import { useStore, type Step } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { Press } from "@/ui/buttons";
import { Group, Page, Row } from "@/ui/page";
import { later, say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

export default function Profile() {
  const router = useRouter();
  const s = useStore();
  const show = (step: Step) => {
    s.setAsk({ step });
    router.back();
  };
  return (
    <Page title="Profile">
      <Press label={`${s.name || "Add your name"}, change your details`} onPress={() => router.push("/details")} buzz={false}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.l, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: color.green }}>
            <T s="title2" maxFontSizeMultiplier={1}>
              {(s.name.trim()[0] ?? "W").toUpperCase()}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T s="title3" numberOfLines={1}>
              {s.name || "Add your name"}
            </T>
            <T s="footnote" c={color.text2}>
              +91 {phoneText(s.phone)}
            </T>
            <T s="footnote" c={color.text2} numberOfLines={1}>
              {s.email || "Add your email for invoices"}
            </T>
          </View>
          <T s="subhead" c={color.greenText}>
            Edit
          </T>
        </View>
      </Press>

      <Group>
        <Row icon={Car} title="Vehicle" sub={s.car ? `${s.car.brand} ${s.car.model}` : "Not chosen yet"} onPress={() => router.push("/vehicle")} />
        <Row icon={Wallet} title="Wallet" value={rupees(s.balance)} onPress={() => router.push("/wallet")} />
        <Row icon={ReceiptText} title="My charges" sub="Receipts and refunds" onPress={() => router.push("/history")} />
      </Group>
      <Group>
        <Row icon={Users} title="Family and friends" sub="Who charges on your account" onPress={() => later("Family and friends")} />
        <Row icon={Gauge} title="Limits" sub="Your own limits for a day or a month" onPress={() => later("Limits")} />
        <Row icon={Bell} title="Notifications" sub="Charge finished, charger free, refunds" toggle={s.notify} onToggle={s.setNotify} />
      </Group>
      <Group>
        <Row icon={Headset} title="Help" onPress={() => later("Help")} />
        <Row icon={FileText} title="Terms and privacy" onPress={() => later("Terms and privacy")} />
      </Group>
      <Group>
        <Row
          icon={LogOut}
          title="Sign out"
          onPress={() => {
            s.signOut();
            router.back();
          }}
        />
        <Row
          icon={Trash2}
          title="Delete account"
          tint={color.red}
          onPress={() =>
            sure("Delete your account?", `Your name, number, vehicle and favourites are removed for good. ${s.balance > 0 ? `The ${rupees(s.balance)} in your wallet goes back to you first. ` : ""}Invoices are kept for as long as the tax rules ask.`, "Delete", () => {
              s.signOut();
              router.back();
            })
          }
        />
      </Group>

      {__DEV__ ? (
        <Group title="Design preview" note="Only here while we design. Not in the finished app.">
          <Row icon={LocateOff} title="Location is off" onPress={() => show("nolocation")} />
          <Row icon={WifiOff} title="No internet" onPress={() => show("nointernet")} />
          <Row icon={MapPinOff} title="No chargers near you" onPress={() => show("empty")} />
          <Row
            icon={CreditCard}
            title="Let the next payment fail"
            toggle={s.payFails}
            onToggle={(on) => {
              s.setPayFails(on);
              if (on) say("The next UPI or card payment fails", "Then it works again.");
            }}
          />
        </Group>
      ) : null}
    </Page>
  );
}
