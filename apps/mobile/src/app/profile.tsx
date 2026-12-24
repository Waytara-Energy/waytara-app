import { Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, CalendarCheck, ChevronRight, FileText, Fingerprint, FlaskConical, Info, LayoutDashboard, Headset, LogOut, Plus, ReceiptText, Settings2, ShieldCheck, SmartphoneNfc, Trash2, Users, Wallet } from "lucide-react-native";
import { whenText } from "@/data/booking";
import { LIVE, SERVER } from "@/data/live/on";
import { useSample } from "@/data/live/sample";
import { rupees } from "@/data/money";
import { tapText } from "@/data/tap";
import { carPicture } from "@/data/car-picture";
import { carFacts, carName } from "@/data/vehicles";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { LOCK_HERE, phoneHasLock, useLockSetting } from "@/ui/app-lock";
import { Circle, Press } from "@/ui/buttons";
import { CarPictureView } from "@/ui/car-picture";
import { gated } from "@/ui/gate";
import { Group, Page, Row } from "@/ui/page";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";
import { lockText, unlock, useUnlockName } from "@/ui/unlock";
import { Avatar, usePicture } from "@/ui/avatar";
import { AccentPick } from "@/ui/accent-pick";

function Profile() {
  const router = useRouter();
  const s = useStore();
  const sample = useSample();
  const [lockOn, setLockOn] = useLockSetting();
  const lockName = useUnlockName();
  const picture = usePicture();
  return (
    <Page title="Profile">
      <Press label={`${s.name || "Add your name"}, +91 ${phoneText(s.phone)}. Your details`} onPress={() => router.push("/details")} buzz={false}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.l, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          <Avatar uri={picture.uri} name={s.name} />
          <View style={{ flex: 1 }}>
            <T s="title3" numberOfLines={1}>
              {s.name || "Add your name"}
            </T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <T s="footnote" c={color.text2}>
                +91 {phoneText(s.phone)}
              </T>
              <BadgeCheck size={14} strokeWidth={2} color={color.greenText} />
            </View>
          </View>
          <ChevronRight size={20} color={color.text3} />
        </View>
      </Press>

      {/* the car: its name and facts on top with the button to manage the vehicles, the picture under them */}
      <View style={{ padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
          <View style={{ flex: 1 }}>
            <T s="headline" numberOfLines={1}>
              {s.car ? carName(s.car) : "No vehicle yet"}
            </T>
            <T s="footnote" c={color.text2} numberOfLines={1}>
              {s.car ? [s.car.plate, carFacts(s.car)].filter(Boolean).join(" · ") || "Your vehicle" : "Add your car to charge"}
              {s.cars.length > 1 ? ` · ${s.cars.length} vehicles` : ""}
            </T>
          </View>
          <Circle icon={s.car ? Settings2 : Plus} label={s.car ? "Manage your vehicles" : "Add a vehicle"} onPress={() => router.push("/vehicles")} inCard />
        </View>
        {s.car && carPicture(s.car) ? <CarPictureView car={s.car} width="100%" style={{ alignSelf: "center", maxWidth: 360, marginTop: space.m }} /> : null}
      </View>

      <Group>
        <Row icon={CalendarCheck} title="Bookings" sub={s.soon ? `${whenText(s.soon.start, Date.now())}, ${s.soon.c.site}` : "None coming up"} onPress={() => router.push("/bookings")} />
        <Row icon={Wallet} title="Wallet" value={rupees(s.balance)} onPress={() => router.push("/wallet")} />
        <Row icon={ReceiptText} title="My charges" sub="Receipts and refunds" onPress={() => router.push("/history")} />
      </Group>
      <Group>
        <Row icon={Users} title="Family and friends" sub={s.members.length ? `${s.members.length} ${s.members.length === 1 ? "person charges" : "people charge"} on your account` : "Let others charge on your account"} onPress={() => router.push("/family")} />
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
        <Row icon={Headset} title="Support" sub={s.reports.some((r) => !r.seen) ? "WayTara answered you" : "Chat with WayTara, emergency numbers"} onPress={() => router.push("/help")} />
        <Row icon={FileText} title="Terms and privacy" onPress={() => router.push("/terms")} />
        <Row icon={Info} title="About" sub="Version, office and contact" onPress={() => router.push("/about")} />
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
          onPress={() => router.push("/delete-account")}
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
