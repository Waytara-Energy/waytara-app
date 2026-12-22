import * as React from "react";
import { Linking, View } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeIn, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { ChevronDown, MessageSquarePlus, Mail, MessageCircle, Phone, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { CONTACT } from "@/data/contact";
import { PROBLEM_NAME, QUESTIONS, STATE_NAME, type Question } from "@/data/help";
import { timeText, useStore } from "@/data/store";
import { Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { Group, Page, Row } from "@/ui/page";
import { Badge } from "@/ui/parts";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, pad, space, spring } from "@/ui/tokens";

/** Opens the phone, WhatsApp or mail app; without one, says what to do by hand. */
const open = (url: string, byHand: string) => void Linking.openURL(url).catch(() => say("This did not open", byHand));

/** Reporting a problem, reaching a person, and the answers to what is asked most. */
export default function Help() {
  const router = useRouter();
  const { reports } = useStore();
  const [on, setOn] = React.useState("");
  return (
    <Page title="Support">
      <Group>
        <Row icon={MessageSquarePlus} title="Start a chat" sub="About a charge, a charger or a payment" onPress={() => router.push("/report")} />
      </Group>
      <View style={{ flexDirection: "row", gap: space.m }}>
        <Reach icon={Phone} title="Call" label={`Call ${CONTACT.phone}`} onPress={() => open(CONTACT.phoneHref, `Call ${CONTACT.phone}`)} />
        <Reach icon={MessageCircle} title="WhatsApp" label="Write on WhatsApp" onPress={() => open(CONTACT.whatsappHref, `Write to ${CONTACT.whatsapp}`)} />
        <Reach icon={Mail} title="Email" label={`Write to ${CONTACT.email}`} onPress={() => open(CONTACT.emailHref, `Write to ${CONTACT.email}`)} />
      </View>
      <T s="footnote" c={color.text2} style={{ marginHorizontal: space.l }}>
        {`${CONTACT.phone}, ${CONTACT.hours}. ${CONTACT.email}. Not settled? Our Grievance Officer: ${CONTACT.grievance}.`}
      </T>
      <View style={{ flexDirection: "row", gap: space.m, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: "rgba(251,191,36,0.10)" }}>
        <TriangleAlert size={20} color={color.amber} />
        <View style={{ flex: 1 }}>
          <T s="subhead">Smoke, fire or sparks? Do not touch the charger or the car. Move away and call 112.</T>
          <Press label="Call 112, the emergency number" onPress={() => open("tel:112", "Call 112")} slop={12} style={{ alignSelf: "flex-start", marginTop: space.s }}>
            <T s="headline" c={color.amber}>
              Call 112
            </T>
          </Press>
        </View>
      </View>
      {reports.length ? (
        <Group title="Your chats" note="We answer here and by email.">
          {reports.map((r) => (
            <Row key={r.id} title={PROBLEM_NAME[r.problem]} sub={`${timeText(r.at)} · No. ${r.no}`} value={r.seen ? STATE_NAME[r.state] : "New answer"} valueTint={r.seen ? undefined : color.greenText} onPress={() => router.push(`/ticket?id=${r.id}`)} />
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

function Reach({ icon, title, label, onPress }: { icon: LucideIcon; title: string; label: string; onPress: () => void }) {
  return (
    <Press label={label} onPress={onPress} style={{ flex: 1 }}>
      <View style={{ alignItems: "center", gap: space.s, paddingVertical: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <Badge icon={icon} at={44} bg={color.green} />
        <T s="footnote" numberOfLines={1} maxFontSizeMultiplier={1.3}>
          {title}
        </T>
      </View>
    </Press>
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
