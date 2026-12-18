import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { Check, CircleAlert } from "lucide-react-native";
import type { Charger } from "@/data/chargers";
import { rupees } from "@/data/money";
import { LIVE } from "@/data/live/on";
import type { Job } from "@/data/store";
import { Button, Link } from "@/ui/buttons";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** The server is asked something that the next step needs. */
export function WaitStep({ text }: { text: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad }}>
      <View style={{ height: 72, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={color.greenText} />
      </View>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
        {text}
      </T>
    </View>
  );
}

/** Paid: the charger is told to start, which takes some seconds. */
export function StartingStep({ c }: { c: Charger }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad }}>
      <View style={{ height: 72, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={color.greenText} />
      </View>
      <T s="title2" center style={{ marginTop: space.s }}>
        Starting the charger
      </T>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
        {c.site}, {c.label}. This can take half a minute. Leave the plug in.
      </T>
    </View>
  );
}

const STEPS = ["Push the plug in all the way, at the car and at the charger.", "Lock the car and wait a few seconds.", "Try again. You do not pay again."];

/** The charger did not start: what helps, another try for the same payment, or the money back. */
export function NoStartStep({ c, job, why, onAgain, onBack, onDone, onHelp }: { c: Charger; job: Job; /** what the charger or the server said */ why?: string; onAgain: () => void; onBack: () => void; onDone: () => void; onHelp: () => void }) {
  const [back, setBack] = React.useState(false);
  const paid = !["wallet", "free", "bill", "family"].includes(job.by);
  if (back)
    return (
      <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: space.l }}>
        <View style={{ alignItems: "center" }}>
          <Badge icon={Check} at={56} bg={color.green} />
          <T s="title2" center style={{ marginTop: space.m }}>
            {paid ? (LIVE ? `${rupees(job.paid)} goes back to you` : `${rupees(job.paid)} is on its way back`) : "Nothing was taken"}
          </T>
          <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
            {paid ? `It goes to where you paid from${LIVE ? ", 10 minutes after you paid" : ""}. Your bank usually shows it in 5 to 7 working days.` : job.by === "family" ? "Nothing was taken from the wallet." : job.by === "bill" ? "Nothing is written on the bill." : job.by === "wallet" ? `All of your ${rupees(job.paid)} is free in your wallet again.` : "Your free kWh are all still there."}
          </T>
        </View>
        <Button title="Done" onPress={onDone} style={{ marginTop: space.xl, marginHorizontal: space.l - pad }} />
      </View>
    );
  return (
    <View accessibilityLiveRegion="assertive" style={{ padding: pad, paddingBottom: space.s }}>
      <Badge icon={CircleAlert} at={56} ink={color.amber} />
      <T s="title2" style={{ marginTop: space.l }}>
        Charging did not start
      </T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        {why || `${c.site}, ${c.label} did not answer.`}
      </T>
      <View style={{ gap: space.m, marginTop: space.l }}>
        {STEPS.map((t, i) => (
          <View key={t} style={{ flexDirection: "row", gap: space.m }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
              <T s="caption" maxFontSizeMultiplier={1.2}>
                {i + 1}
              </T>
            </View>
            <T s="subhead" style={{ flex: 1, marginTop: 2 }}>
              {t}
            </T>
          </View>
        ))}
      </View>
      {paid ? (
        <T s="footnote" c={color.text2} style={{ marginTop: space.l }}>
          If it does not start within 10 minutes, your {rupees(job.paid)} goes back by itself.
        </T>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.m, marginTop: space.l, marginHorizontal: space.l - pad }}>
        <Button
          title={paid ? "Money back" : "Not now"}
          quiet
          onPress={() => {
            onBack();
            setBack(true);
          }}
          style={{ flex: 1 }}
        />
        <Button title="Try again" onPress={onAgain} style={{ flex: 1 }} />
      </View>
      <Link title="Get help" onPress={onHelp} />
    </View>
  );
}
