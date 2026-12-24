import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, Camera as CameraIcon, MailWarning } from "lucide-react-native";
import { checkedEmail, checkEmailCode, sendEmailCode } from "@/data/email-check";
import { emailOk, nameOk } from "@/data/person";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { Avatar, usePicture } from "@/ui/avatar";
import { goBack } from "@/ui/back";
import { Button, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { haptic } from "@/ui/haptics";
import { Page } from "@/ui/page";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, radius, space } from "@/ui/tokens";

/** The picture, the name, the number that signs in (not changed here) and the e-mail for invoices, proved with a code. */
function Details() {
  const router = useRouter();
  const s = useStore();
  const picture = usePicture();
  const [name, setName] = React.useState(s.name);
  const [email, setEmail] = React.useState(s.email);
  const [proved, setProved] = React.useState<string | null>(null);
  // the code step: sent to this address, the code typed, busy, what went wrong
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [wrong, setWrong] = React.useState<string | null>(null);
  const [saving, save] = useSave();
  React.useEffect(() => {
    void checkedEmail().then(setProved);
  }, []);
  const clean = email.trim().toLowerCase();
  const isProved = !!clean && proved === clean;
  const ok = nameOk(name) && emailOk(email);
  const send = async () => {
    setBusy(true);
    setWrong(null);
    const w = await sendEmailCode(clean);
    setBusy(false);
    if (w) return setWrong(w);
    setSentTo(clean);
    setCode("");
  };
  const check = async () => {
    setBusy(true);
    setWrong(null);
    const w = await checkEmailCode(clean, code);
    if (!w) await s.saveYou(name.trim() || s.name, clean);
    setBusy(false);
    if (w) return setWrong(w);
    haptic.good();
    setProved(clean);
    setSentTo(null);
  };
  return (
    <Page
      title="Your details"
      foot={
        <Button
          title={saving ? "Saving" : "Save"}
          disabled={!ok || saving || (name === s.name && email === s.email)}
          onPress={() =>
            void save(
              () => s.saveYou(name.trim(), email.trim()),
              () => goBack(router, "/profile"),
            )
          }
        />
      }
    >
      <View style={{ alignItems: "center", paddingVertical: space.s }}>
        <Press label={picture.uri ? "Change your profile picture" : "Add a profile picture"} onPress={picture.change}>
          <View>
            <Avatar uri={picture.uri} name={name || s.name} at={96} />
            <View style={{ position: "absolute", right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
              <CameraIcon size={16} strokeWidth={2} color={color.text} />
            </View>
          </View>
        </Press>
      </View>
      <View style={{ gap: space.l }}>
        <Labelled text="Name">
          <Field label="Name" placeholder="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" />
        </Labelled>
        <Labelled text="Mobile">
          <View accessible accessibilityLabel={`+91 ${phoneText(s.phone)}, verified`} style={{ height: 52, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.well }}>
            <T s="body" style={{ flex: 1 }}>
              +91 {phoneText(s.phone)}
            </T>
            <BadgeCheck size={18} strokeWidth={2} color={color.greenText} />
            <T s="footnote" c={color.greenText}>
              Verified
            </T>
          </View>
          <T s="footnote" c={color.text3}>
            To change the number, sign out and sign in with the new one.
          </T>
        </Labelled>
        <Labelled text="E-mail for invoices">
          <Field
            label="Email"
            placeholder="Email"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setSentTo(null);
              setWrong(null);
            }}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {!clean || !emailOk(email) ? null : isProved ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <BadgeCheck size={16} strokeWidth={2} color={color.greenText} />
              <T s="footnote" c={color.greenText}>
                Verified
              </T>
            </View>
          ) : sentTo === clean ? (
            <View style={{ gap: space.s }}>
              <T s="footnote" c={color.text2}>
                We sent a 6-digit code to {clean}. Type it here.
              </T>
              <Field label="Code from the e-mail" placeholder="6-digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
              <View style={{ flexDirection: "row", gap: space.m }}>
                <Button title="Send again" quiet disabled={busy} onPress={() => void send()} style={{ flex: 1 }} />
                <Button title={busy ? "Checking" : "Verify"} disabled={busy || code.length !== 6} onPress={() => void check()} style={{ flex: 1 }} />
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, padding: space.m, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.amberFill }}>
              <MailWarning size={18} color={color.amber} />
              <T s="footnote" style={{ flex: 1 }}>
                Not verified yet. Verify it so invoices and receipts reach you.
              </T>
              <Button title={busy ? "Sending" : "Send code"} disabled={busy} onPress={() => void send()} style={{ paddingHorizontal: space.l }} />
            </View>
          )}
          {wrong ? (
            <T s="footnote" c={color.red}>
              {wrong}
            </T>
          ) : null}
        </Labelled>
      </View>
    </Page>
  );
}

const Labelled = ({ text, children }: { text: string; children: React.ReactNode }) => (
  <View style={{ gap: space.s }}>
    <T s="footnote" c={color.text2}>
      {text}
    </T>
    {children}
  </View>
);

export default gated(Details);
