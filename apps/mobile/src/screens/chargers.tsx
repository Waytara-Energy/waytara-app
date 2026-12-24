import { ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Circle as Ring } from "react-native-svg";
import { Ban, Bell, BellRing, CarFront, Clock3, CloudOff, Lock, Tag, Wrench, Zap, type LucideIcon } from "lucide-react-native";
import { KindIcon, kindOf } from "@/ui/charger-kind";
import { isPlug, PlugIcon } from "@/ui/plug-face";
import { Button, Press, type Tone } from "@/ui/buttons";
import { Pager } from "@/ui/pager";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { kmText, placeText, rupees, stateText, type Charger, type Down } from "@/data/chargers";
import { LIVE } from "@/data/live/on";

const DOT = { free: color.greenText, busy: color.amber, off: color.text3 };
/** "21 minutes", "1 hour 5 minutes", for screen readers */
const minWords = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);
/** the width of the directions square at the top right */
const TILE = 76;

/** The chargers grouped by place, each place where its first (nearest) charger is in the list. Every group holds indexes into the list. */
export function places(list: Charger[]): number[][] {
  const by = new Map<string, number[]>();
  list.forEach((x, i) => {
    const k = x.siteId ?? x.site;
    const g = by.get(k);
    if (g) g.push(i);
    else by.set(k, [i]);
  });
  return [...by.values()];
}

/** The charger a place opens on: the first free one, otherwise the first. */
export const firstOf = (list: Charger[], g: number[]) => g.find((i) => list[i].state === "free") ?? g[0];

/** "3 chargers, 2 available" */
const countText = (g: Charger[]) => {
  const free = g.filter((x) => x.state === "free").length;
  return `${g.length} chargers, ${free ? `${free} available` : "none available"}`;
};

/**
 * The Charge buttons of one place, one for each charger, in a row that slides: the drawing of its kind, AC or DC and the power. A press starts
 * the charge at that charger; the one slid to the middle is the one the card shows the price of. One charger: one button over the whole width.
 */
function Buttons({ g, list, at, onAt, width, told, onTell, onCharge }: { g: number[]; list: Charger[]; at: number; onAt: (i: number) => void; width: number; told: string[]; onTell: (id: string) => void; onCharge: (i: number) => void }) {
  const one = g.length === 1;
  // the next button shows at the edge, so it is clear that the row slides
  const w = one ? width - space.l * 2 : width - space.l * 2 - 56;
  const step = w + space.m;
  const start = Math.max(0, g.indexOf(at));
  if (one) {
    const x = list[g[0]];
    return (
      <View style={{ paddingHorizontal: space.l }}>
        <ChargeButton c={x} kind told={told.includes(x.id)} onTell={() => onTell(x.id)} onCharge={() => onCharge(g[0])} />
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      snapToInterval={step}
      decelerationRate="fast"
      contentOffset={{ x: start * step, y: 0 }}
      contentContainerStyle={{ gap: space.m, paddingHorizontal: space.l }}
      onMomentumScrollEnd={(e) => {
        const k = Math.min(g.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step)));
        if (g[k] !== at) onAt(g[k]);
      }}
    >
      {g.map((j) => {
        const x = list[j];
        return (
          <View key={x.id} style={{ width: w }}>
            <ChargeButton c={x} kind told={told.includes(x.id)} onTell={() => onTell(x.id)} onCharge={() => onCharge(j)} />
          </View>
        );
      })}
    </ScrollView>
  );
}
const DOWN: Record<Down, LucideIcon> = { offline: CloudOff, maintenance: Wrench, broken: Ban };

/** The state as a small dial: a full green ring when it is free, the minutes left in an amber one, or why it cannot be used. */
export function Dial({ c, at = 48 }: { c: Charger; at?: number }) {
  const w = 4;
  const round = Math.PI * (at - w);
  const wait = c.state === "busy" ? c.freeInMin : undefined;
  // a charge is at most an hour away in the ring; more than that stays nearly empty
  const share = c.state === "free" ? 1 : wait ? Math.max(0.06, 1 - wait / 60) : 0;
  const Icon = c.state === "free" ? Zap : c.state === "busy" ? Clock3 : DOWN[c.down ?? "offline"];
  return (
    <View accessible accessibilityLabel={stateText(c)} style={{ width: at, height: at, alignItems: "center", justifyContent: "center" }}>
      <View style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Svg width={at} height={at}>
          <Ring cx={at / 2} cy={at / 2} r={(at - w) / 2} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={w} fill="none" />
          {share ? <Ring cx={at / 2} cy={at / 2} r={(at - w) / 2} stroke={DOT[c.state]} strokeWidth={w} strokeLinecap="round" fill="none" strokeDasharray={[share * round, round]} /> : null}
        </Svg>
      </View>
      {wait ? (
        <>
          <T s="headline" maxFontSizeMultiplier={1} style={{ lineHeight: 18, fontVariant: ["tabular-nums"] }}>
            {wait}
          </T>
          <T s="caption" c={color.text2} maxFontSizeMultiplier={1} style={{ fontSize: 9, lineHeight: 11 }}>
            min
          </T>
        </>
      ) : (
        <Icon size={19} strokeWidth={1.9} color={c.state === "off" ? color.text2 : DOT[c.state]} fill={c.state === "free" ? DOT.free : "none"} />
      )}
    </View>
  );
}

/** The state now, in words with a dot: never colour alone. */
export function State({ c }: { c: Charger }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: DOT[c.state] }} />
      <T s="footnote" c={color.text2}>
        {stateText(c)}
      </T>
    </View>
  );
}

export function Price({ c, left }: { c: Charger; /** at the left edge, with room on the right for something else */ left?: boolean }) {
  if (c.allowance || c.noPrice)
    return (
      <View style={{ height: 76, justifyContent: "center" }}>
        <T s="title2" center={!left} style={{ fontSize: 30, lineHeight: 38 }}>
          {!c.allowance ? "No price yet" : c.free?.from === "family" ? "Family account" : "Free for you"}
        </T>
      </View>
    );
  return (
    <View accessible accessibilityLabel={`${rupees(c.price)} per kilowatt hour${c.was ? `, was ${rupees(c.was)}` : ""}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: left ? "flex-start" : "center", gap: space.s, height: 76 }}>
      <T s="hero">{rupees(c.price)}</T>
      <View>
        {c.was ? (
          <T s="subhead" c={color.text3} style={{ textDecorationLine: "line-through" }}>
            {rupees(c.was)}
          </T>
        ) : null}
        <T s="subhead" c={color.text2}>
          /kWh
        </T>
      </View>
    </View>
  );
}

/** One line under the price: when it is free again or why it is not working, otherwise the stars and the offer. */
export function Extras({ c }: { c: Charger }) {
  const text = c.allowance ?? c.offer;
  if (c.state !== "free") {
    const Icon = c.state === "busy" ? Clock3 : DOWN[c.down ?? "offline"];
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 20 }}>
        <Icon size={15} color={c.state === "busy" ? color.amber : color.text2} />
        <T s="footnote" c={c.state === "busy" ? color.amber : color.text2} style={{ fontFamily: "Poppins_500Medium" }}>
          {c.state === "busy" ? stateText(c) : (c.back ?? (c.down === "maintenance" || c.down === "broken" ? stateText(c) : "No signal from the charger"))}
        </T>
      </View>
    );
  }
  // an offer, or who may charge here, in the same green card as in the opened card
  const offer = c.offers?.[0] ?? (text ? { title: text, text: "" } : null);
  return (
    <View style={{ gap: space.s }}>
      {offer ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.m, paddingVertical: 8, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(74,222,128,0.10)" }}>
          <Tag size={16} color={color.greenText} />
          <T s="footnote" c={color.greenText} numberOfLines={1} style={{ flex: 1, fontFamily: "Poppins_600SemiBold" }}>
            {offer.title}
            {offer.text ? <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_400Regular" }}>{` · ${offer.text}`}</T> : null}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** What can be done with this charger now: charge, be told when it is free, or nothing while it does not work. The button says the state, too. */
export function ChargeButton({ c, told, charging, onTell, onCharge, kind }: { c: Charger; told: boolean; charging?: boolean; onTell: () => void; onCharge: () => void; /** with the drawing of the charger's kind and AC or DC */ kind?: boolean }) {
  if (charging) return <Button title="You are charging now" disabled style={{ flex: 1 }} />;
  // the plug it has, which is what a driver checks; the charger drawing when the plug is not known
  const ink = c.state === "free" ? color.text : color.text3;
  const lead = kind ? (c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={24} ink={ink} /> : <KindIcon kind={kindOf(c)} at={22} ink={ink} />) : undefined;
  const kw = c.kw && `${kind && c.current ? `${c.current} ` : ""}${c.kw} kW`;
  // a car is in it, or it is turned off: its state in colour, and it cannot be pressed
  const tone = toneOf(c);
  if (tone) {
    const dark = tone === "fault" ? "#FFFFFF" : tone === "service" ? "#2A1500" : "#1F1400";
    const word = tone === "inUse" ? "In use" : tone === "service" ? "Maintenance" : "Out of service";
    return <Button tone={tone} lead={kind ? (c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={24} ink={dark} /> : <KindIcon kind={kindOf(c)} at={22} ink={dark} />) : undefined} title={[word, kw].filter(Boolean).join(" · ")} label={`${c.label}, ${word.toLowerCase()}${c.kw ? `, ${c.current} ${c.kw} kilowatts` : ""}`} disabled style={{ flex: 1 }} />;
  }
  if (c.state === "free") return <Button lead={lead} title={["Available", c.kw && `${kind && c.current ? `${c.current} ` : ""}${c.kw} kW`].filter(Boolean).join(" · ")} label={`${c.label}, available${c.kw ? `, ${c.current} ${c.kw} kilowatts` : ""}. Charge here`} onPress={onCharge} style={{ flex: 1 }} />;
  // the server cannot tell anybody yet when a charger is free
  if (c.state === "busy" && !LIVE) return <Button title={told ? "Alert is on" : "Notify me"} icon={told ? BellRing : Bell} quiet onPress={onTell} style={{ flex: 1 }} />;
  return <Button lead={lead} title={[stateText(c), kw].filter(Boolean).join(" · ")} disabled style={{ flex: 1 }} />;
}

/** The colour of a charger's state: a car in it (in use), maintenance or out of service; none when free or just offline. */
export function toneOf(c: Charger): Tone | undefined {
  if (c.state === "busy" && LIVE) return "inUse";
  if (c.state === "free" && c.plugged) return "inUse";
  if (c.state === "off" && c.down === "maintenance") return "service";
  if (c.state === "off" && c.down === "broken") return "fault";
  return undefined;
}

/** The chargers in the glass card: swipe, or the arrows over the card. The glass stays, what is in it slides. */
export function ChargersStep({ list, at, onAt, km, drive, width, onOpen, onCharge, told, onTell, onDirections }: { list: Charger[]; at: number; onAt: (i: number) => void; km: (c: Charger) => number; /** minutes by car, when the road distance is known */ drive: (c: Charger) => number | undefined; width: number; onOpen: (c: Charger) => void; /** charge at this charger of the list */ onCharge: (i: number) => void; told: string[]; onTell: (id: string) => void; onDirections: (c: Charger) => void }) {
  const c = list[at];
  // one card for each place; its chargers are picked inside the card
  const groups = places(list);
  const gi = Math.max(0, groups.findIndex((g) => g.includes(at)));
  // how far, by car when the road is known, sits in the directions button at the top right; booking is in the opened card
  const away = kmText(km(c));
  const mins = drive(c);
  const right = TILE + 12;
  return (
    <View style={{ paddingBottom: space.l }}>
      <Pager count={groups.length} at={gi} onAt={(i) => onAt(firstOf(list, groups[i]))} width={width}>
        {(i) => {
          const g = groups[i];
          const x = list[i === gi ? at : firstOf(list, g)];
          const many = g.length > 1;
          return (
            <Press label={`${x.site}, ${x.label}, ${stateText(x)}. Open`} buzz={false} onPress={() => onOpen(x)} style={{ width }}>
              <View style={{ padding: pad, paddingBottom: space.l }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: right }}>
                  {x.private ? <Lock size={16} color={color.text2} /> : null}
                  <T s="title3" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.site}
                  </T>
                </View>
                <T s="footnote" c={color.text2} numberOfLines={1} style={{ marginTop: 2, paddingRight: right }}>
                  {many ? [x.area, countText(g.map((j) => list[j]))].filter(Boolean).join(" · ") : placeText(x)}
                </T>
                <View style={{ height: space.l }} />
                <Price c={x} />
                <View style={{ height: space.s }} />
                <Extras c={x} />
              </View>
            </Press>
          );
        }}
      </Pager>
      <View style={{ position: "absolute", top: pad - 10, right: pad - 12, flexDirection: "row" }}>
        <Press label={`Directions${mins ? `, ${minWords(mins)} by car` : ""}${away ? `, ${away}` : ""}`} onPress={() => onDirections(c)}>
          {/* the way there: the distance on a soft green tile with a car, which reads as "directions" */}
          <Animated.View key={c.id} entering={FadeInDown.duration(260)} style={{ minWidth: TILE, paddingVertical: 5, paddingLeft: 5, paddingRight: space.m, borderRadius: radius.inner, borderCurve: "continuous", flexDirection: "row", alignItems: "center", gap: space.s, backgroundColor: "rgba(74,222,128,0.10)", borderWidth: 0.5, borderColor: "rgba(74,222,128,0.28)" }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(74,222,128,0.16)" }}>
              <CarFront size={15} strokeWidth={2} color={color.greenText} />
            </View>
            {away ? (
              <T s="headline" maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontFamily: "Poppins_600SemiBold" }}>
                {away}
              </T>
            ) : null}
          </Animated.View>
        </Press>
      </View>
      <Buttons key={gi} g={groups[gi]} list={list} at={at} onAt={onAt} width={width} told={told} onTell={onTell} onCharge={onCharge} />
      <View accessible accessibilityLabel={`Place ${gi + 1} of ${groups.length}`} style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: space.l }}>
        {groups.length > 12 ? (
          <T s="caption" c={color.text2}>
            {gi + 1} of {groups.length}
          </T>
        ) : null}
        {(groups.length > 12 ? [] : groups).map((g, i) => (
          <View key={list[g[0]].id} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === gi ? color.text : "rgba(255,255,255,0.32)" }} />
        ))}
      </View>
    </View>
  );
}
