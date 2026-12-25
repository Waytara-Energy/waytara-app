import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, Camera as CameraIcon } from "lucide-react-native";
import { checkedEmail, checkEmailCode, sendEmailCode } from "@/data/email-check";
import { checkPhoneChange, sendPhoneChange } from "@/data/live/phone";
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
import { color, space } from "@/ui/tokens";

/** The picture, the name, the number that signs in and the e-mail for invoices; a new number or e-mail is proved with a code sent to it. */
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
  // a new number: typed, the code sent to it, the code typed, busy, what went wrong
  const [newPhone, setNewPhone] = React.useState(s.phone);
  const [phoneSent, setPhoneSent] = React.useState(false);
  const [phoneCode, setPhoneCode] = React.useState("");
  const [phoneBusy, setPhoneBusy] = React.useState(false);
  const [phoneWrong, setPhoneWrong] = React.useState<string | null>(null);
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
  const sendPhone = async () => {
    setPhoneBusy(true);
    setPhoneWrong(null);
    const w = await sendPhoneChange(newPhone);
    setPhoneBusy(false);
    if (w) return setPhoneWrong(w);
    setPhoneSent(true);
    setPhoneCode("");
  };
  const checkPhone = async () => {
    setPhoneBusy(true);
    setPhoneWrong(null);
    const w = await checkPhoneChange(newPhone, phoneCode);
    if (!w) await s.phoneChanged(newPhone);
    setPhoneBusy(false);
    if (w) return setPhoneWrong(w);
    haptic.good();
    setPhoneSent(false);
  };
  const stopPhone = () => {
    setNewPhone(s.phone);
    setPhoneSent(false);
    setPhoneWrong(null);
  };
  const phoneSame = newPhone === s.phone;
  const phoneOk = newPhone.length === 10 && /^[6-9]/.test(newPhone) && !phoneSame;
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
          {!phoneSent ? (
            <Field
              label="Mobile number"
              placeholder="Mobile number"
              lead="+91"
              value={phoneText(newPhone)}
              onChangeText={(t) => {
                setNewPhone(t.replace(/\D/g, "").slice(0, 10));
                setPhoneWrong(null);
              }}
              keyboardType="number-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              tail={
                phoneSame ? (
                  <View style={{ paddingHorizontal: 10 }}>
                    <BadgeCheck size={18} strokeWidth={2} color={color.greenText} accessibilityLabel="Verified" />
                  </View>
                ) : phoneOk ? (
                  <Act title="Send code" busy={phoneBusy} onPress={() => void sendPhone()} />
                ) : undefined
              }
            />
          ) : (
            <Field
              label={`Code sent to +91 ${phoneText(newPhone)}`}
              placeholder="6-digit code"
              value={phoneCode}
              onChangeText={(t) => setPhoneCode(t.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              tail={<Act title="Verify" busy={phoneBusy} disabled={phoneCode.length !== 6} onPress={() => void checkPhone()} />}
            />
          )}
          {phoneSent ? (
            <Hint text={`Code sent to +91 ${phoneText(newPhone)}`} wrong={phoneWrong} again={() => void sendPhone()} onCancel={stopPhone} />
          ) : phoneWrong ? (
            <T s="footnote" c={color.red}>
              {phoneWrong}
            </T>
          ) : null}
        </Labelled>
        <Labelled text="E-mail for invoices">
          {sentTo === clean && !isProved ? (
            <Field
              label={`Code sent to ${clean}`}
              placeholder="6-digit code"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              tail={<Act title="Verify" busy={busy} disabled={code.length !== 6} onPress={() => void check()} />}
            />
          ) : (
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
              tail={
                !clean || !emailOk(email) ? undefined : isProved ? (
                  <View style={{ paddingHorizontal: 10 }}>
                    <BadgeCheck size={18} strokeWidth={2} color={color.greenText} accessibilityLabel="Verified" />
                  </View>
                ) : (
                  <Act title="Verify" busy={busy} onPress={() => void send()} />
                )
              }
            />
          )}
          {sentTo === clean && !isProved ? (
            <Hint text={`Code sent to ${clean}`} wrong={wrong} again={() => void send()} onCancel={() => setSentTo(null)} />
          ) : wrong ? (
            <T s="footnote" c={color.red}>
              {wrong}
            </T>
          ) : clean && emailOk(email) && !isProved ? (
            <T s="footnote" c={color.text3}>
              Not verified
            </T>
          ) : null}
        </Labelled>
      </View>
    </Page>
  );
}

/** A short green action inside a field: "Change", "Send code", "Verify". */
function Act({ title, label, busy, disabled, onPress }: { title: string; label?: string; busy?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Press label={label ?? title} disabled={disabled || busy} onPress={onPress}>
      {/* drawn anew when it turns on: Android keeps the square corners if only the fill changes */}
      <View key={disabled ? "off" : "on"} style={{ minHeight: 40, minWidth: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderRadius: 20, borderCurve: "continuous", overflow: "hidden", backgroundColor: disabled ? "transparent" : color.greenFill }}>
        {busy ? (
          <ActivityIndicator size="small" color={color.greenText} />
        ) : (
          <T s="footnote" c={disabled ? color.text3 : color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
            {title}
          </T>
        )}
      </View>
    </Press>
  );
}

/** One quiet line under a field: where the code went, what went wrong, Resend and Cancel. */
function Hint({ text, wrong, again, onCancel }: { text?: string; wrong: string | null; again?: () => void; onCancel: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
      <T s="footnote" c={wrong ? color.red : color.text3} style={{ flex: 1 }} numberOfLines={2}>
        {wrong ?? text ?? ""}
      </T>
      {again ? (
        <Press label="Send the code again" onPress={again}>
          <T s="footnote" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold", paddingVertical: 6 }}>
            Resend
          </T>
        </Press>
      ) : null}
      <Press label="Cancel" onPress={onCancel}>
        <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_600SemiBold", paddingVertical: 6 }}>
          Cancel
        </T>
      </Press>
    </View>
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
