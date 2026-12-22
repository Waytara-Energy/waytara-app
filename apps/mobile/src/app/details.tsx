import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { emailOk, nameOk } from "@/data/person";
import { useStore } from "@/data/store";
import { phoneText } from "@/screens/sign-in";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { gated } from "@/ui/gate";
import { Page } from "@/ui/page";
import { useSave } from "@/ui/save";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** Name and email, and the number that signs in (it cannot be changed here). */
function Details() {
  const router = useRouter();
  const s = useStore();
  const [name, setName] = React.useState(s.name);
  const [email, setEmail] = React.useState(s.email);
  const ok = nameOk(name) && emailOk(email);
  const [busy, save] = useSave();
  return (
    <Page
      title="Your details"
      foot={
        <Button
          title={busy ? "Saving" : "Save"}
          disabled={!ok || busy || (name === s.name && email === s.email)}
          onPress={() =>
            void save(
              () => s.saveYou(name.trim(), email.trim()),
              () => goBack(router, "/profile"),
            )
          }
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
          You sign in with +91 {phoneText(s.phone)}, verified by SMS. To change the number, sign out and sign in with the new one.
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

export default gated(Details);
