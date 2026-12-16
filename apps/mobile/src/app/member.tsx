import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { NO_LIMITS } from "@/data/limits";
import { nameOk } from "@/data/person";
import { useStore } from "@/data/store";
import { LimitFields, limitsFrom, textsOf } from "@/screens/limit-fields";
import { phoneText } from "@/screens/sign-in";
import { Button, Link } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Group, Page } from "@/ui/page";
import { sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** Adding somebody to the account, or changing their name and limits. */
export default function MemberPage() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { members, setMembers, phone: own } = useStore();
  const m = members.find((x) => x.id === id);
  const [name, setName] = React.useState(m?.name ?? "");
  const [phone, setPhone] = React.useState(m?.phone ?? "");
  const [text, setText] = React.useState(() => textsOf(m ?? NO_LIMITS));
  const limits = limitsFrom(text);
  const there = !m && (phone === own || members.some((x) => x.phone === phone));
  const ok = nameOk(name) && /^[6-9]\d{9}$/.test(phone) && !there && !!limits;
  const save = () => {
    if (!limits) return;
    const next = { name: name.trim(), phone, ...limits };
    setMembers((x) => (m ? x.map((y) => (y.id === m.id ? { ...y, ...next } : y)) : [...x, { id: Date.now().toString(36), used: { day: 0, week: 0, month: 0 }, ...next }]));
    haptic.good();
    router.back();
  };
  return (
    <Page title={m ? m.name : "Add someone"} foot={<Button title={m ? "Save" : "Add"} disabled={!ok} onPress={save} />}>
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
      </Group>
      {m ? (
        <Link
          title="Remove from my account"
          onPress={() =>
            sure(`Remove ${m.name}?`, "They can no longer charge with your wallet or your free kWh.", "Remove", () => {
              setMembers((x) => x.filter((y) => y.id !== m.id));
              router.back();
            })
          }
        />
      ) : null}
    </Page>
  );
}
