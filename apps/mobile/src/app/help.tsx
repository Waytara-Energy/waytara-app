import * as React from "react";
import { Linking, ScrollView, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeIn, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { Ambulance, ChevronDown, Flame, MessageSquarePlus, Phone, Siren, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { PROBLEM_NAME, QUESTIONS, STATE_NAME, type Question } from "@/data/help";
import { timeText, useStore } from "@/data/store";
import { Circle, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, margin, pad, space, spring } from "@/ui/tokens";

/** Numbers to call when something is wrong at a charger; a press opens the phone's keypad with the number. */
const EMERGENCY: { n: string; title: string; text: string; icon: LucideIcon; tint: "red" | "amber" }[] = [
  { n: "112", title: "Any emergency", text: "Police, fire or ambulance, from any phone.", icon: Siren, tint: "red" },
  { n: "101", title: "Fire or smoke", text: "Move away from the charger and the car first.", icon: Flame, tint: "red" },
  { n: "108", title: "Ambulance", text: "Someone is hurt or got a shock.", icon: Ambulance, tint: "red" },
  { n: "1033", title: "On a highway", text: "Breakdown or accident on a national highway.", icon: TriangleAlert, tint: "amber" },
];

/** Emergency numbers on top, a chat with WayTara support, your chats, and the answers to what is asked most. */
export default function Help() {
  const router = useRouter();
  const { reports } = useStore();
  const [on, setOn] = React.useState("");
  const { width } = useWindowDimensions();
  const card = Math.min(width - margin * 2 - 40, 420);
  return (
    <Page title="Support" right={<Circle icon={MessageSquarePlus} label="Start a new chat" onPress={() => router.push("/report")} inCard />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={card + space.m} decelerationRate="fast" style={{ marginHorizontal: -margin }} contentContainerStyle={{ gap: space.m, paddingHorizontal: margin }}>
        {EMERGENCY.map((x) => (
          <Press key={x.n} label={`${x.title}: call ${x.n}`} onPress={() => void Linking.openURL(`tel:${x.n}`).catch(() => say(`Call ${x.n}`, "Dial it on your phone."))}>
            <View style={{ width: card, flexDirection: "row", alignItems: "center", gap: space.m, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: x.tint === "red" ? color.redFill : color.amberFill }}>
              <Badge icon={x.icon} at={44} ink={x.tint === "red" ? color.red : color.amber} bg={color.solid} />
              <View style={{ flex: 1 }}>
                <T s="headline" numberOfLines={1}>
                  {x.title} · {x.n}
                </T>
                <T s="footnote" c={color.text2} numberOfLines={2}>
                  {x.text}
                </T>
              </View>
              <Phone size={20} color={x.tint === "red" ? color.red : color.amber} />
            </View>
          </Press>
        ))}
      </ScrollView>
      <Group>
        <Row icon={MessageSquarePlus} title="Chat with WayTara" sub="About a charge, a charger, a payment or a refund" onPress={() => router.push("/report")} />
      </Group>
      {reports.length ? (
        <Group title="Your chats">
          {reports.map((r) => (
            <Row key={r.id} title={`#${r.no} · ${PROBLEM_NAME[r.problem]}`} sub={timeText(r.at)} value={r.seen ? STATE_NAME[r.state] : "New answer"} valueTint={r.seen ? undefined : color.greenText} onPress={() => router.push(`/ticket?id=${r.id}`)} />
          ))}
        </Group>
      ) : null}
      {QUESTIONS.map((g) => (
        <Group key={g.title} title={g.title}>
          {g.list.map((x) => (
            <Ask
              key={x.q}
              x={x}
              on={on === x.q}
              onPress={() => {
                haptic.pick();
                setOn(on === x.q ? "" : x.q);
              }}
            />
          ))}
        </Group>
      ))}
    </Page>
  );
}

/** A question that opens its answer below it. */
function Ask({ x, on, onPress }: { x: Question; on: boolean; onPress: () => void }) {
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: withSpring(on ? "180deg" : "0deg", spring.move) }] }));
  return (
    <View>
      <Press label={`${x.q}${x.q.endsWith("?") ? "" : "."} ${on ? "Close" : "Open"} the answer`} selected={on} onPress={onPress} buzz={false}>
        <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.l, paddingVertical: space.m }}>
          <T s="body" style={{ flex: 1 }}>
            {x.q}
          </T>
          <Animated.View style={turn}>
            <ChevronDown size={18} color={color.text3} />
          </Animated.View>
        </View>
      </Press>
      {on ? (
        <Animated.View entering={FadeIn.duration(260)} accessibilityLiveRegion="polite">
          <T s="subhead" c={color.text2} style={{ paddingHorizontal: space.l, paddingBottom: space.l }}>
            {x.a}
          </T>
        </Animated.View>
      ) : null}
    </View>
  );
}
