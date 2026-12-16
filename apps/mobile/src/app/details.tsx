import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Page } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

export const emailOk = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());

/** Name and email, and the number that signs in (it cannot be changed here). */
export default function Details() {
  const router = useRouter();
  const s = useStore();
  const [name, setName] = React.useState(s.name);
  const [email, setEmail] = React.useState(s.email);
  const ok = name.trim().length > 1 && (!email.trim() || emailOk(email));
  return (
    <Page
      title="Your details"
      foot={
        <Button
          title="Save"
          disabled={!ok || (name === s.name && email === s.email)}
          onPress={() => {
            s.setName(name.trim());
            s.setEmail(email.trim());
            router.back();
          }}
        />
      }
    >
      <View style={{ gap: space.l }}>
        <Labelled text="Name">
          <Field label="Name" placeholder="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" />
        </Labelled>
        <Labelled text="Email for invoices">
          <Field label="Email" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} />
        </Labelled>
        <T s="footnote" c={color.text2}>
          You sign in with +91 {phoneText(s.phone)}. To change the number, sign out and sign in with the new one.
        </T>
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
