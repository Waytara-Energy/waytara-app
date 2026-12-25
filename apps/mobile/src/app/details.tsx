import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useRouter } from "expo-router";
import { BadgeCheck, Camera as CameraIcon, X } from "lucide-react-native";
import { checkedEmail, checkEmailCode, sendEmailCode } from "@/data/email-check";
import { checkPhoneChange, sendPhoneChange } from "@/data/live/phone";
import { emailOk, nameOk } from "@/data/person";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { Avatar, usePicture } from "@/ui/avatar";
import { goBack } from "@/ui/back";
import { Button, Press } from "@/ui/buttons";
import { CodeBoxes } from "@/ui/code-boxes";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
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
  const [phone, setPhone] = React.useState(s.phone);
  // which one waits for its code, sending now, and what went wrong when sending
  const [waiting, setWaiting] = React.useState<"phone" | "email" | null>(null);
  const [sending, setSending] = React.useState<"phone" | "email" | null>(null);
  const [phoneWrong, setPhoneWrong] = React.useState<string | null>(null);
  const [emailWrong, setEmailWrong] = React.useState<string | null>(null);
  const [saving, save] = useSave();
  React.useEffect(() => {
    void checkedEmail().then(setProved);
  }, []);
  React.useEffect(() => setPhone(s.phone), [s.phone]);

  const clean = email.trim().toLowerCase();
  const emailProved = !!clean && proved === clean;
  const phoneSame = phone === s.phone;
  const phoneOk = phone.length === 10 && /^[6-9]/.test(phone);
  const ok = nameOk(name) && emailOk(email);

  const sendPhone = async () => {
    setSending("phone");
    setPhoneWrong(null);
    const w = await sendPhoneChange(phone);
    setSending(null);
    if (w) return setPhoneWrong(w);
    setWaiting("phone");
  };
  const sendEmail = async () => {
    setSending("email");
    setEmailWrong(null);
    const w = await sendEmailCode(clean);
    setSending(null);
    if (w) return setEmailWrong(w);
    setWaiting("email");
  };

  return (
    <Page
      title="Your details"
      foot={
        <Button
          title={saving ? "Saving" : "Save"}
          disabled={!ok || saving || !!waiting || (name === s.name && email === s.email)}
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
      <View style={{ gap: space.xl }}>
        <Labelled text="Name">
          <Field label="Name" placeholder="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" />
        </Labelled>

        <Labelled text="Mobile">
          <Field
            label="Mobile number"
            placeholder="Mobile number"
            lead="+91"
            value={phoneText(phone)}
            onChangeText={(t) => {
              setPhone(t.replace(/\D/g, "").slice(0, 10));
              setPhoneWrong(null);
            }}
            editable={waiting !== "phone"}
            keyboardType="number-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            style={waiting === "phone" ? { color: color.text2 } : undefined}
            tail={waiting === "phone" ? <Stop label="Cancel the new number" onPress={() => { setWaiting(null); setPhone(s.phone); }} /> : phoneSame ? <Verified /> : phoneOk ? <Act title="Verify" busy={sending === "phone"} onPress={() => void sendPhone()} /> : undefined}
          />
          {waiting === "phone" ? (
            <CodeBoxes
              to={`+91 ${phoneText(phone)}`}
              check={async (c) => {
                const w = await checkPhoneChange(phone, c);
                if (!w) await s.phoneChanged(phone);
                return w;
              }}
              resend={() => sendPhoneChange(phone)}
              onDone={() => setWaiting(null)}
            />
          ) : phoneWrong ? (
            <Wrong text={phoneWrong} />
          ) : null}
        </Labelled>

        <Labelled text="E-mail for invoices">
          <Field
            label="Email"
            placeholder="Email"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setEmailWrong(null);
            }}
            editable={waiting !== "email"}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
            style={waiting === "email" ? { color: color.text2 } : undefined}
            tail={waiting === "email" ? <Stop label="Cancel the code" onPress={() => setWaiting(null)} /> : !clean || !emailOk(email) ? undefined : emailProved ? <Verified /> : <Act title="Verify" busy={sending === "email"} onPress={() => void sendEmail()} />}
          />
          {waiting === "email" ? (
            <CodeBoxes
              to={clean}
              check={async (c) => {
                const w = await checkEmailCode(clean, c);
                if (!w) await s.saveYou(name.trim() || s.name, clean);
                return w;
              }}
              resend={() => sendEmailCode(clean)}
              onDone={() => {
                setProved(clean);
                setWaiting(null);
              }}
            />
          ) : emailWrong ? (
            <Wrong text={emailWrong} />
          ) : null}
        </Labelled>
      </View>
    </Page>
  );
}

/** The X at the end of a field that waits for its code: stops waiting, the same X as the clear button of Name. */
const Stop = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Press label={label} onPress={onPress} buzz={false}>
    <View style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
      <X size={18} color={color.text3} />
    </View>
  </Press>
);

/** Proved: a small green tick and the word, quiet. */
const Verified = () => (
  <View accessible accessibilityLabel="Verified" style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10 }}>
    <BadgeCheck size={16} strokeWidth={2.25} color={color.greenText} />
    <T s="footnote" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
      Verified
    </T>
  </View>
);

/** The one action inside a field: a green word, nothing around it. */
function Act({ title, busy, onPress }: { title: string; busy?: boolean; onPress: () => void }) {
  return (
    <Press label={title} disabled={busy} onPress={onPress}>
      <View style={{ minHeight: 44, minWidth: 64, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" }}>
        {busy ? (
          <ActivityIndicator size="small" color={color.greenText} />
        ) : (
          <T s="subhead" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
            {title}
          </T>
        )}
      </View>
    </Press>
  );
}

const Wrong = ({ text }: { text: string }) => (
  <T s="footnote" c={color.red} accessibilityLiveRegion="polite">
    {text}
  </T>
);

const Labelled = ({ text, children }: { text: string; children: React.ReactNode }) => (
  <View style={{ gap: space.s }}>
    <T s="footnote" c={color.text2}>
      {text}
    </T>
    {children}
  </View>
);

export default gated(Details);
