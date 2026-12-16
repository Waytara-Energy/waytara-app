import { View } from "react-native";
import { useRouter } from "expo-router";
import { UserPlus, Users } from "lucide-react-native";
import { inHours, minuteText } from "@/data/limits";
import { MEMBERS_MAX, useStore } from "@/data/store";
import { LimitBars } from "@/screens/limit-fields";
import { phoneText } from "@/screens/sign-in";
import { Button, Press } from "@/ui/buttons";
import { Empty, Page } from "@/ui/page";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** Who charges on this account, and how much each of them has used. */
export default function Family() {
  const router = useRouter();
  const { members } = useStore();
  const full = members.length >= MEMBERS_MAX;
  return (
    <Page title="Family and friends" foot={<Button title={full ? `At most ${MEMBERS_MAX} people` : "Add someone"} icon={full ? undefined : UserPlus} disabled={full} onPress={() => router.push("/member")} />}>
      {members.length ? (
        <T s="subhead" c={color.text2} style={{ marginHorizontal: space.l }}>
          They sign in with their own number and charge with your wallet and your free kWh, within the limits you set.
        </T>
      ) : (
        <Empty icon={Users} title="Nobody added yet" text={`Up to ${MEMBERS_MAX} people can charge with your wallet and your free kWh, within the limits you set.`} />
      )}
      {members.map((m) => (
        <Press key={m.id} label={`${m.name}, change limits`} onPress={() => router.push(`/member?id=${m.id}`)} buzz={false}>
          <View style={{ padding: space.l, gap: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
                <T s="headline" maxFontSizeMultiplier={1}>
                  {m.name[0].toUpperCase()}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T s="headline" numberOfLines={1}>
                  {m.name}
                </T>
                <T s="footnote" c={color.text2}>
                  +91 {phoneText(m.phone)}
                </T>
              </View>
              <T s="subhead" c={color.greenText}>
                Edit
              </T>
            </View>
            <LimitBars limits={m} used={m.used} extras={m} />
            {m.hours ? (
              <T s="footnote" c={inHours(m.hours, Date.now()) ? color.text2 : color.amber}>
                Charges {minuteText(m.hours.from)} to {minuteText(m.hours.to)}
                {inHours(m.hours, Date.now()) ? "" : ". Not at this hour"}
              </T>
            ) : null}
          </View>
        </Press>
      ))}
    </Page>
  );
}
