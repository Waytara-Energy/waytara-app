import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarSync, Clock3 } from "lucide-react-native";
import { extraLeft, NO_EXTRAS, NO_LIMITS } from "@/data/limits";
import { nameOk } from "@/data/person";
import { useStore } from "@/data/store";
import { HoursFields, LimitFields, limitsFrom, textsOf } from "@/screens/limit-fields";
import { phoneText } from "@/screens/sign-in";
import { goBack } from "@/ui/back";
import { Button, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { useSave } from "@/ui/save";
import { sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** Adding somebody to the account, or changing their name and limits. */
function MemberPage() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { members, saveMember, removeMember, phone: own } = useStore();
  const [busy, saves] = useSave();
  const m = members.find((x) => x.id === id);
  const [name, setName] = React.useState(m?.name ?? "");
  const [phone, setPhone] = React.useState(m?.phone ?? "");
  const [text, setText] = React.useState(() => textsOf(m ?? NO_LIMITS));
  const [hours, setHours] = React.useState(m?.hours ?? null);
  const [carry, setCarry] = React.useState(m?.carry ?? false);
  const [more, setMore] = React.useState(0);
  const limits = limitsFrom(text);
  const daily = !!limits?.day;
  const had = m ?? NO_EXTRAS;
  const there = !m && (phone === own || members.some((x) => x.phone === phone));
  const ok = nameOk(name) && /^[6-9]\d{9}$/.test(phone) && !there && !!limits;
  const save = () => {
    if (!limits) return;
    const next = { id: m?.id, name: name.trim(), phone, ...limits, hours, carry: carry && daily, extra: had.extra, extraUsed: had.extraUsed };
    void saves(
      () => saveMember(next, more),
      () => {
        haptic.good();
        goBack(router, "/family");
      },
    );
  };
  return (
    <Page title={m ? m.name : "Add someone"} foot={<Button title={busy ? "Saving" : m ? "Save" : "Add"} disabled={!ok || busy} onPress={save} />}>
      <View style={{ gap: space.m }}>
        <Field label="Name" placeholder="Name" value={name} onChangeText={setName} autoCapitalize="words" autoCorrect={false} maxLength={40} />
        {m ? (
          <T s="footnote" c={color.text2} style={{ marginHorizontal: space.l }}>
            +91 {phoneText(m.phone)}
          </T>
        ) : (
          <Field label="Mobile number" lead="+91" placeholder="Mobile number" value={phoneText(phone)} onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(-10))} keyboardType="number-pad" />
        )}
        {there ? (
          <T s="footnote" c={color.red} style={{ marginHorizontal: space.l }}>
            {phone === own ? "This is your own number." : "This number is already on your account."}
          </T>
        ) : null}
      </View>
      <Group title="Limits" note="Leave a field empty for no limit. They can charge with your wallet up to these limits.">
        <View style={{ padding: space.l }}>
          <LimitFields value={text} onChange={setText} />
        </View>
        <Row icon={CalendarSync} title="Keep what is left over" sub={daily ? "kWh not used today count for the next days, until Sunday" : "Set a limit for a day first"} toggle={carry && daily} onToggle={(on) => daily && setCarry(on)} />
      </Group>
      <Group title="Hours">
        <Row icon={Clock3} title="Only at certain hours" sub={hours ? "Charging ends at the later time" : "They can charge at any time"} toggle={!!hours} onToggle={(on) => setHours(on ? { from: 360, to: 1320 } : null)} />
        {hours ? <HoursFields value={hours} onChange={setHours} /> : null}
      </Group>
      <Group title="Extra kWh" note="For once, on top of the limits. They are used when a limit is reached.">
        <View style={{ padding: space.l, gap: space.m }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
            <T s="body" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
              {extraLeft(had)} kWh left{more ? ` + ${more} kWh` : ""}
            </T>
            {more ? (
              <Press label="Do not add extra" onPress={() => setMore(0)} slop={12}>
                <T s="subhead" c={color.text2}>
                  Undo
                </T>
              </Press>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", gap: space.s }}>
            {[5, 10, 20].map((n) => (
              <Chip key={n} title={`+${n} kWh`} label={`Add ${n} kilowatt hours`} onPress={() => setMore((x) => Math.min(500, x + n))} />
            ))}
          </View>
        </View>
      </Group>
      {m ? (
        <Link
          title="Remove from my account"
          onPress={() =>
            sure(`Remove ${m.name}?`, "They can no longer charge with your wallet or your free kWh.", "Remove", () =>
              void saves(
                () => removeMember(m.id),
                () => goBack(router, "/family"),
              ),
            )
          }
        />
      ) : null}
    </Page>
  );
}

export default gated(MemberPage);
