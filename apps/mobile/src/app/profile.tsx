import { Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, Camera as CameraIcon, CalendarCheck, Car, FileText, Fingerprint, FlaskConical, Gauge, LayoutDashboard, Headset, LogOut, ReceiptText, ShieldCheck, SmartphoneNfc, Trash2, Users, Wallet } from "lucide-react-native";
import { owedOf } from "@/data/autopay";
import { whenText } from "@/data/booking";
import { limitsText } from "@/data/limits";
import { LIVE, SERVER } from "@/data/live/on";
import { useSample } from "@/data/live/sample";
import { rupees } from "@/data/money";
import { tapText } from "@/data/tap";
import { carPicture } from "@/data/car-picture";
import { carFacts, carName } from "@/data/vehicles";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { LOCK_HERE, phoneHasLock, useLockSetting } from "@/ui/app-lock";
import { Press } from "@/ui/buttons";
import { CarPictureView } from "@/ui/car-picture";
import { gated } from "@/ui/gate";
import { Group, Page, Row } from "@/ui/page";
import { useSave } from "@/ui/save";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { lockText, unlock, useUnlockName } from "@/ui/unlock";
import { Avatar, usePicture } from "@/ui/avatar";
import { AccentPick } from "@/ui/accent-pick";

function Profile() {
  const router = useRouter();
  const s = useStore();
  const [, save] = useSave();
  const sample = useSample();
  const [lockOn, setLockOn] = useLockSetting();
  const lockName = useUnlockName();
  const picture = usePicture();
  return (
    <Page title="Profile">
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.l, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <Press label={picture.uri ? "Change your profile picture" : "Add a profile picture"} onPress={picture.change}>
          <View>
            <Avatar uri={picture.uri} name={s.name} />
            <View style={{ position: "absolute", right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
              <CameraIcon size={13} strokeWidth={2} color={color.text} />
            </View>
          </View>
        </Press>
        <Press label={`${s.name || "Add your name"}, change your details`} onPress={() => router.push("/details")} buzz={false} style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
            <View style={{ flex: 1 }}>
              <T s="title3" numberOfLines={1}>
                {s.name || "Add your name"}
              </T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLabel={`+91 ${phoneText(s.phone)}, verified`}>
                <T s="footnote" c={color.text2}>
                  +91 {phoneText(s.phone)}
                </T>
                <BadgeCheck size={14} strokeWidth={2} color={color.greenText} />
              </View>
              <T s="footnote" c={color.text2} numberOfLines={1}>
                {s.email || "Add your email"}
              </T>
            </View>
            <T s="subhead" c={color.greenText}>
              Edit
            </T>
          </View>
        </Press>
      </View>

      {s.car && carPicture(s.car) ? (
        <Press label={`Your car, ${carName(s.car)}. Change it`} onPress={() => router.push("/vehicles")} buzz={false}>
          <View style={{ padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
            <CarPictureView car={s.car} width="100%" style={{ alignSelf: "center", maxWidth: 360, marginBottom: space.m }} />
            <T s="headline" numberOfLines={1}>
              {carName(s.car)}
            </T>
            {carFacts(s.car) || s.car.plate ? (
              <T s="footnote" c={color.text2} numberOfLines={1}>
                {[s.car.plate, carFacts(s.car)].filter(Boolean).join(" · ")}
              </T>
            ) : null}
          </View>
        </Press>
      ) : null}

      <Group>
        <Row icon={Car} title="Vehicles" sub={s.car ? `${carName(s.car)}${s.cars.length > 1 ? ` and ${s.cars.length - 1} more` : ""}` : "Not chosen yet"} onPress={() => router.push("/vehicles")} />
        <Row icon={CalendarCheck} title="Bookings" sub={s.soon ? `${whenText(s.soon.start, Date.now())}, ${s.soon.c.site}` : "None coming up"} onPress={() => router.push("/bookings")} />
        <Row icon={Wallet} title="Wallet" value={rupees(s.balance)} onPress={() => router.push("/wallet")} />
        <Row icon={ReceiptText} title="My charges" sub="Receipts and refunds" onPress={() => router.push("/history")} />
      </Group>
      <Group>
        <Row icon={Users} title="Family and friends" sub={s.members.length ? `${s.members.length} ${s.members.length === 1 ? "person charges" : "people charge"} on your account` : "Let others charge on your account"} onPress={() => router.push("/family")} />
        <Row icon={Gauge} title="Limits" sub={limitsText(s.limits)} onPress={() => router.push("/limits")} />
        {LIVE && !__DEV__ ? null : <Row icon={SmartphoneNfc} title="Tap to charge" sub={s.tap.on ? tapText(s.tap) : "Hold your phone to the charger"} value={s.tap.on ? undefined : "Off"} onPress={() => router.push("/tap")} />}
        <Row icon={ShieldCheck} title="Permissions" sub="Notifications, location, camera" onPress={() => router.push("/permissions")} />
        {LOCK_HERE ? (
          <Row
            icon={Fingerprint}
            title="App lock"
            sub={lockText(lockName)}
            toggle={lockOn}
            onToggle={(to) =>
              void (async () => {
                if (to && !(await phoneHasLock())) return say("Your phone has no screen lock", Platform.OS === "ios" ? "Set a passcode in your iPhone's settings first." : "Set a fingerprint, face or code in your phone's settings first.");
                // turning it off needs the owner of the phone, too
                if (!to && (await unlock("Turn off the app lock")) === "no") return;
                setLockOn(to);
              })()
            }
          />
        ) : null}
      </Group>
      <Group title="App colour" note="Dark or light follows your phone's setting.">
        <AccentPick />
      </Group>
      <Group>
        <Row icon={Headset} title="Support" sub={s.reports.some((r) => !r.seen) ? "WayTara answered you" : "Chat with us, call us, answers"} onPress={() => router.push("/help")} />
        <Row icon={FileText} title="Terms and privacy" onPress={() => router.push("/terms")} />
      </Group>
      <Group>
        <Row
          icon={LogOut}
          title="Sign out"
          onPress={() => sure("Sign out?", "You need a new SMS code to sign in again.", "Sign out", () => void s.signOut().then(() => router.dismissTo("/")))}
        />
        <Row
          icon={Trash2}
          title="Delete account"
          tint={color.red}
          onPress={() => {
            if (owedOf(s.balance)) return say(`${rupees(owedOf(s.balance))} is still due`, "Add it to your wallet first. Then you can delete your account.");
            sure("Delete your account?", `Your name, number, vehicle and favourites are removed for good. ${s.balance > 0 ? `The ${rupees(s.balance)} in your wallet goes back to you first. ` : ""}Invoices are kept for as long as the tax rules ask.`, "Delete", () =>
              void save(s.deleteAccount, async () => {
                // on the website WayTara deletes it by hand
                if (LIVE) say("We have your request", "We delete your account and tell you when it is done.");
                await s.signOut();
                router.dismissTo("/");
              }),
            );
          }}
        />
      </Group>

      {SERVER ? (
        <Group note="For site owners and their team. Shows only the chargers you may manage.">
          <Row icon={LayoutDashboard} title="Charger management" onPress={() => router.push("/manage")} />
        </Group>
      ) : null}

      {sample.may && !SERVER ? (
        <Group note="Only WayTara's test numbers see this.">
          <Row icon={FlaskConical} title="Sample data" value={sample.on ? "On" : "Off"} onPress={() => router.push("/samples")} />
          <Row icon={LayoutDashboard} title="Charger management" sub="Design for owners and teams, made-up data" onPress={() => router.push("/manage")} />
        </Group>
      ) : null}

      {__DEV__ && !LIVE ? (
        <Group note="Only here while we design. Not in the finished app.">
          <Row icon={FlaskConical} title="Design preview" sub="Faults, bookings, AutoPay, lock screen" onPress={() => router.push("/preview")} />
          <Row icon={LayoutDashboard} title="Charger management" sub="Design for owners and teams" onPress={() => router.push("/manage")} />
        </Group>
      ) : null}
    </Page>
  );
}

export default gated(Profile);
