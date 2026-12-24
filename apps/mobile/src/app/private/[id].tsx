import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Clock, IndianRupee, Lock, MapPin, NotebookPen, Zap } from "lucide-react-native";
import type { PrivateCharger } from "@/data/scan";
import { useStore } from "@/data/store";
import { WaitStep } from "@/screens/start";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Empty, Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/**
 * A private charger this number is not on the list of, scanned or tapped: it says so, and offers the nearest charger or to ask
 * the owner for access, for an amount in ₹ or kWh. The owner answers in the app; allowed, the charger shows for this number.
 */
export default function PrivateChargerPage() {
  const router = useRouter();
  const s = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [c, setC] = React.useState<PrivateCharger | null | undefined>(undefined);
  const [asking, setAsking] = React.useState(false);
  const [byKwh, setByKwh] = React.useState(false);
  const [text, setText] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, save] = useSave();
  const read = React.useEffectEvent(async () => setC(await s.privateCharger(id)));
  React.useEffect(() => {
    void read();
  }, [id]);
  const nearest = () => (router.canGoBack() ? router.dismissTo("/") : router.replace("/"));

  if (c === undefined)
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: "center" }}>
        <WaitStep text="Opening the charger" />
      </View>
    );
  if (c === null)
    return (
      <Page title="Charger" foot={<Button title="Show the map" onPress={nearest} />}>
        <Empty icon={MapPin} title="Charger not found" text="We do not know this charger, or you may charge here already. Look for it on the map." />
      </Page>
    );

  const n = Number(text.replace(",", "."));
  const valid = Number.isFinite(n) && n > 0;
  const kwh = valid ? (byKwh ? n : n / c.price) : 0;
  const amount = valid ? (byKwh ? Math.ceil(n * c.price) : Math.round(n)) : 0;
  const okSize = kwh >= 1 && kwh <= 200;
  const kind = `${c.current === "dc" ? "DC" : "AC"} · ${c.kw} kW · ₹${c.price}/kWh`;

  const foot = c.asked ? (
    <Button title="Find the nearest charger" onPress={nearest} />
  ) : asking ? (
    <Button
      title={busy ? "Sending" : !valid ? (byKwh ? "Enter the kWh" : "Enter the amount") : okSize ? "Send request" : "Ask for 1 to 200 kWh"}
      disabled={!valid || !okSize || busy}
      onPress={() =>
        void save(async () => {
          const e = await s.askAccess(c.id, Math.round(kwh * 10) / 10, byKwh ? null : amount, note.trim());
          if (e) return e;
          haptic.good();
          setC({ ...c, asked: { kwh: Math.round(kwh * 10) / 10, amount: byKwh ? null : amount, at: Date.now() } });
          setAsking(false);
          return null;
        })
      }
    />
  ) : (
    <View style={{ gap: space.s }}>
      <Button title="Request access" icon={Lock} onPress={() => setAsking(true)} />
      <Button title="Find the nearest charger" quiet onPress={nearest} />
    </View>
  );

  return (
    <Page title="Private charger" foot={foot}>
      <View style={{ alignItems: "center", gap: space.s, paddingTop: space.l, paddingBottom: space.xl }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.solid, alignItems: "center", justifyContent: "center" }}>
          <Lock size={28} color={color.text} strokeWidth={1.8} />
        </View>
        <T s="title2" center>
          {c.site}
        </T>
        <T c={color.text2} center>
          {[c.name, c.area].filter(Boolean).join(" · ")}
        </T>
        <T s="caption" c={color.text3} center>
          {kind}
        </T>
      </View>

      <View style={{ backgroundColor: color.solid, borderRadius: pad, borderCurve: "continuous", borderWidth: 1, borderColor: color.line, padding: space.l, gap: space.s }}>
        <T s="headline">This is a private charger</T>
        <T c={color.text2}>You don't have access to charge your car here. Find the nearest charger, or ask the owner for access.</T>
      </View>

      {c.asked ? (
        <View style={{ backgroundColor: color.solid, borderRadius: pad, borderCurve: "continuous", borderWidth: 1, borderColor: color.line, padding: space.l, gap: space.s, marginTop: space.l, flexDirection: "row", alignItems: "center" }}>
          <Clock size={22} color={color.amber} strokeWidth={1.8} />
          <View style={{ flex: 1, gap: 2 }}>
            <T s="headline">Waiting for the owner</T>
            <T c={color.text2}>
              You asked for {c.asked.amount ? `₹${c.asked.amount} (about ${Math.round(c.asked.kwh * 10) / 10} kWh)` : `${Math.round(c.asked.kwh * 10) / 10} kWh`}. We let you know when they answer.
            </T>
          </View>
        </View>
      ) : null}

      {asking && !c.asked ? (
        <View style={{ gap: space.m, marginTop: space.l }}>
          <View style={{ flexDirection: "row", gap: space.s }}>
            <Chip title="₹ Amount" on={!byKwh} onPress={() => setByKwh(false)} />
            <Chip title="kWh" on={byKwh} onPress={() => setByKwh(true)} />
          </View>
          <Field
            label={byKwh ? "How many kWh" : "How much, in ₹"}
            icon={byKwh ? Zap : IndianRupee}
            placeholder={byKwh ? "For example 10" : "For example 200"}
            keyboardType="decimal-pad"
            value={text}
            onChangeText={(t) => setText(t.replace(/[^0-9.,]/g, "").slice(0, 7))}
            autoFocus
          />
          {valid ? (
            <T s="caption" c={color.text2}>
              {byKwh ? `About ₹${amount} at ₹${c.price}/kWh` : `About ${Math.round(kwh * 10) / 10} kWh at ₹${c.price}/kWh`}
            </T>
          ) : null}
          <Field label="A note for the owner (optional)" icon={NotebookPen} placeholder="For example: visiting Flat 4B" value={note} onChangeText={(t) => setNote(t.slice(0, 200))} />
          <T s="caption" c={color.text3}>
            The owner decides. If they allow it, the charger shows for your number for 7 days, for this many kWh.
          </T>
        </View>
      ) : null}
    </Page>
  );
}
