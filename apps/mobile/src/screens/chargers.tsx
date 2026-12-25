import * as React from "react";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { ActivityIndicator, ScrollView, View } from "react-native";
import Svg, { Circle as Ring } from "react-native-svg";
import { Ban, Bell, BellRing, Clock3, CloudOff, Info, Lock, Navigation, Star, Tag, Wrench, Zap, type LucideIcon } from "lucide-react-native";
import { FACILITY } from "@/ui/facility";
import { KindIcon, kindOf } from "@/ui/charger-kind";
import { isPlug, PlugIcon } from "@/ui/plug-face";
import { Button, Press, type Tone } from "@/ui/buttons";
import { Pager } from "@/ui/pager";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { byUse, hoursText, kmText, placeText, rupees, stateText, waitText, type Charger, type Down } from "@/data/chargers";
import { LIVE } from "@/data/live/on";

// getters: read when drawn, so they follow the look
const DOT = { get free() { return color.greenText; }, get busy() { return color.amber; }, get off() { return color.text3; } };
/** "21 minutes", "1 hour 5 minutes", for screen readers */
const minWords = (m: number) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);
/** the space for the price and the line under it, the same on every place so the card does not jump */
const BODY = 76 + 8 + 36 + 24;

/** Where a charger stands at its place: free first, then in use, under maintenance, and offline last. */
export { byUse };

/** The chargers grouped by place, each place where its first (nearest) charger is in the list. Every group holds indexes into the list,
 *  in the order of byUse. */
export function places(list: Charger[]): number[][] {
  const by = new Map<string, number[]>();
  list.forEach((x, i) => {
    const k = x.siteId ?? x.site;
    const g = by.get(k);
    if (g) g.push(i);
    else by.set(k, [i]);
  });
  return [...by.values()].map((g) => g.sort((i, j) => byUse(list[i], list[j])));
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
  // the chosen button sits in the middle and the ones next to it show equally at both edges, so it is clear that the row slides
  const w = one ? width - space.l * 2 : width - space.l * 2 - 56;
  const side = (width - w) / 2;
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
      contentContainerStyle={{ gap: space.m, paddingHorizontal: side }}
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
          <Ring cx={at / 2} cy={at / 2} r={(at - w) / 2} stroke={color.text} strokeOpacity={0.14} strokeWidth={w} fill="none" />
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
    <View accessible accessibilityLabel={`${rupees(c.price)} per kilowatt hour${c.was ? `, was ${rupees(c.was)}` : ""}`} style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: left ? "flex-start" : "center", gap: space.s, height: 76 }}>
      <T s="hero">{rupees(c.price)}</T>
      <View style={{ paddingBottom: 12 }}>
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

/** The one thing under the price, the most useful first: a notice about the place, an offer, the rating, what is there, the hours. */
export function belowOf(c: Charger): "notice" | "offer" | "rating" | "facilities" | "hours" | null {
  // in use: when it is free and how to hear about it, in place of everything else
  if (toneOf(c) === "inUse") return "notice";
  if (c.update || (c.state === "off" && c.back) || (c.state === "busy" && c.freeInMin)) return "notice";
  if (c.allowance || c.offer || c.offers?.length) return "offer";
  if (c.rating && c.rating.count > 0) return "rating";
  if (c.facilities.length) return "facilities";
  if (c.open || c.weekend) return "hours";
  return null;
}

/** The line under the price; nothing when there is nothing to say (the price then stands in the middle). */
export function Extras({ c, told }: { c: Charger; /** Notify is on for it */ told?: boolean }) {
  const what = belowOf(c);
  const row = { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, minHeight: 36 } as const;
  if (what === "notice" && toneOf(c) === "inUse") {
    const now = c.freeInMin ? `Free in about ${waitText(c.freeInMin)}.` : c.plugged ? "A car is plugged in." : "In use now.";
    const then = told ? "We will tell you when it is free." : "Turn on Notify to hear when it is free.";
    return (
      <View style={{ ...row, paddingHorizontal: space.m, paddingVertical: 8, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.amberFill }}>
        <Clock3 size={16} color={color.amber} />
        <T s="footnote" c={color.amber} numberOfLines={2} style={{ flexShrink: 1, fontFamily: "Poppins_500Medium" }}>
          {`${now} ${then}`}
        </T>
      </View>
    );
  }
  if (what === "notice") {
    // in use: the minutes until it is free, then the site's notice; under maintenance: when it is back. In the state's colour
    const busy = c.state === "busy" && !!c.freeInMin;
    const fixing = c.state === "off" && c.down === "maintenance";
    const first = busy ? `Free in about ${waitText(c.freeInMin!)}` : c.state === "off" ? c.back : undefined;
    const text = [first, c.update].filter(Boolean).join(" · ");
    const ink = fixing ? color.service : color.amber;
    const Icon = busy ? Clock3 : fixing ? Wrench : Info;
    return (
      <View style={{ ...row, paddingHorizontal: space.m, paddingVertical: 8, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: fixing ? "rgba(91,155,240,0.14)" : color.amberFill }}>
        <Icon size={16} color={ink} />
        <T s="footnote" c={ink} numberOfLines={2} style={{ flexShrink: 1, fontFamily: "Poppins_500Medium" }}>
          {text}
        </T>
      </View>
    );
  }
  if (what === "offer") {
    const offer = c.offers?.[0] ?? { title: (c.allowance ?? c.offer) as string, text: "" };
    return (
      <View style={{ ...row, paddingHorizontal: space.m, paddingVertical: 8, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.greenFill }}>
        <Tag size={16} color={color.greenText} />
        <T s="footnote" c={color.greenText} numberOfLines={1} style={{ flexShrink: 1, fontFamily: "Poppins_600SemiBold" }}>
          {offer.title}
          {offer.text ? <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_400Regular" }}>{` · ${offer.text}`}</T> : null}
        </T>
      </View>
    );
  }
  if (what === "rating" && c.rating) {
    // one calm pill: the score in a small badge, a word for it and how many drivers rated the place
    const avg = c.rating.avg;
    const n = c.rating.count;
    const word = avg >= 4.5 ? "Excellent" : avg >= 4 ? "Very good" : avg >= 3.5 ? "Good" : avg >= 2.5 ? "Okay" : "Poor";
    return (
      <View accessible accessibilityLabel={`Rated ${avg.toFixed(1)} of 5, ${word.toLowerCase()}, by ${n} ${n === 1 ? "driver" : "drivers"}`} style={{ ...row, alignSelf: "center", paddingLeft: 6, paddingRight: space.m, paddingVertical: 6, borderRadius: 999, backgroundColor: color.well, borderWidth: 0.5, borderColor: color.line }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: color.amberFill }}>
          <Star size={13} color={color.amber} fill={color.amber} strokeWidth={1.8} />
          <T s="footnote" c={color.amber} style={{ fontFamily: "Poppins_700Bold", lineHeight: 18 }}>
            {avg.toFixed(1)}
          </T>
        </View>
        <T s="footnote" numberOfLines={1} style={{ flexShrink: 1, fontFamily: "Poppins_600SemiBold" }}>
          {word}
          <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_400Regular" }}>{` · ${n} ${n === 1 ? "rating" : "ratings"}`}</T>
        </T>
      </View>
    );
  }
  if (what === "facilities")
    return (
      <View accessible accessibilityLabel={`At this place: ${c.facilities.slice(0, 5).map((f) => FACILITY[f][1]).join(", ")}`} style={{ ...row, gap: space.m }}>
        {c.facilities.slice(0, 5).map((f) => {
          const [Glyph] = FACILITY[f];
          return (
            <View key={f} style={{ width: 40, height: 40, borderRadius: 12, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: color.fill, borderWidth: 0.5, borderColor: color.line }}>
              <Glyph size={19} strokeWidth={1.7} color={color.text} />
            </View>
          );
        })}
      </View>
    );
  if (what === "hours") {
    const today = new Date().getDay();
    return (
      <View style={row}>
        <Clock3 size={15} color={color.text2} />
        <T s="footnote" c={color.text2}>
          Today {hoursText(c, today)}
        </T>
      </View>
    );
  }
  return null;
}

/** What can be done with this charger now: charge, be told when it is free, or nothing while it does not work. The button says the state, too. */
export function ChargeButton({ c, told, charging, onTell, onCharge, kind, price }: { c: Charger; told: boolean; charging?: boolean; onTell: () => void; onCharge: () => void; /** with the drawing of the charger's kind and AC or DC */ kind?: boolean; /** the price per kWh in place of the power (the charger's own page) */ price?: boolean }) {
  if (charging) return <Button title="You are charging now" disabled style={{ flex: 1 }} />;
  // the plug it has, which is what a driver checks; the charger drawing when the plug is not known
  const ink = c.state === "free" ? color.text : color.text3;
  const lead = kind ? (c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={24} ink={ink} /> : <KindIcon kind={kindOf(c)} at={22} ink={ink} />) : undefined;
  // on the charger's own page the price stands in place of the power, whatever the state
  const priced = price && !c.allowance && !c.noPrice;
  const kw = priced ? `${rupees(c.price)}/kWh` : c.kw && `${kind && c.current ? `${c.current} ` : ""}${c.kw} kW`;
  // a car is in it, or it is turned off: its state in colour, and it cannot be pressed
  const tone = toneOf(c);
  if (tone) {
    const dark = tone === "fault" ? "#FFFFFF" : tone === "service" ? "#061A36" : "#1F1400";
    const word = tone === "inUse" ? "In use" : tone === "service" ? "Maintenance" : "Offline";
    const leadT = kind ? (c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={24} ink={dark} /> : <KindIcon kind={kindOf(c)} at={22} ink={dark} />) : undefined;
    // in use or under maintenance: the driver can ask to be told when it can be used again
    if (LIVE && (tone === "inUse" || (tone === "service" && c.state === "off")))
      // on the charger's own page the button is narrow: a bell stands for "Notify", so the price stays readable
      return <Button tone={tone} lead={leadT} icon={priced ? (told ? BellRing : Bell) : undefined} title={priced ? kw || (told ? "Alert on" : "Notify") : [told ? "Alert on" : "Notify", kw].filter(Boolean).join(" · ")} label={told ? `${c.label}, ${word.toLowerCase()}. You will be told when it is free. Turn the alert off` : `${c.label}, ${word.toLowerCase()}. Tell me when it is free`} onPress={onTell} style={{ flex: 1 }} />;
    return <Button tone={tone} lead={kind ? (c.plug && isPlug(c.plug) ? <PlugIcon plug={c.plug} at={24} ink={dark} /> : <KindIcon kind={kindOf(c)} at={22} ink={dark} />) : undefined} title={[word, kw].filter(Boolean).join(" · ")} label={`${c.label}, ${word.toLowerCase()}${c.kw ? `, ${c.current} ${c.kw} kilowatts` : ""}`} disabled style={{ flex: 1 }} />;
  }
  // free: the green says it is available; on the charger's own page (narrow) only the price shows, so it can be read
  if (c.state === "free") return <Button lead={lead} title={priced ? `${rupees(c.price)}/kWh` : ["Available", c.kw && `${kind && c.current ? `${c.current} ` : ""}${c.kw} kW`].filter(Boolean).join(" · ")} label={`${c.label}, available${priced ? `, ${rupees(c.price)} per kilowatt hour` : c.kw ? `, ${c.current} ${c.kw} kilowatts` : ""}. Charge here`} onPress={onCharge} style={{ flex: 1 }} />;
  // the server cannot tell anybody yet when a charger is free
  if (c.state === "busy" && !LIVE) return <Button title={told ? "Alert is on" : "Notify me"} icon={told ? BellRing : Bell} quiet onPress={onTell} style={{ flex: 1 }} />;
  return <Button lead={lead} title={[stateText(c), kw].filter(Boolean).join(" · ")} disabled style={{ flex: 1 }} />;
}

/** The colour of a charger's state: a car in it (in use) or maintenance; none when free or offline (grey). */
export function toneOf(c: Charger): Tone | undefined {
  if (c.state === "busy" && LIVE) return "inUse";
  if (c.state === "free" && c.plugged) return "inUse";
  if (c.state === "off" && c.down === "maintenance") return "service";
  return undefined;
}

/** The chargers in the glass card: swipe, or the arrows over the card. The glass stays, what is in it slides. */
/** Words shown one after another in the same place, each sliding up into view, every 2 s (Start, the time, the length). */
function Turns({ words }: { words: string[] }) {
  const [i, setI] = React.useState(0);
  const key = words.join("|");
  React.useEffect(() => {
    setI(0);
    if (words.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % words.length), 2000);
    return () => clearInterval(t);
    // the words, not the array, decide it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const word = words[i % words.length] ?? words[0];
  // as wide as the widest word on screen, so the button keeps one width while the words change: every word is laid out, unseen,
  // one under the other, and the box clips to one line
  const style = { fontFamily: "Poppins_600SemiBold", textAlign: "center" as const };
  return (
    <View style={{ height: 22, overflow: "hidden" }}>
      <View style={{ opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {words.map((w) => (
          <T key={w} s="subhead" numberOfLines={1} maxFontSizeMultiplier={1.2} style={[style, { lineHeight: 22 }]}>
            {w}
          </T>
        ))}
      </View>
      <Animated.View key={`${key}-${i}`} entering={FadeInDown.duration(260)} exiting={FadeOutUp.duration(200)} style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
        <T s="subhead" numberOfLines={1} maxFontSizeMultiplier={1.2} style={[style, { lineHeight: 22 }]}>
          {word}
        </T>
      </Animated.View>
    </View>
  );
}

export function ChargersStep({ list, at, onAt, km, drive, width, onOpen, onCharge, told, onTell, onDirections, routed, roadText = [] }: { /** the road to this place: being fetched (a spinner in the direction button) or on the map (the button reads Start) */ routed?: (c: Charger) => "loading" | "ready" | null; /** the road's time and length ("17 min", "2.8 km"): the Start button shows them in turn with Start */ roadText?: string[]; list: Charger[]; at: number; onAt: (i: number) => void; km: (c: Charger) => number; /** minutes by car, when the road distance is known */ drive: (c: Charger) => number | undefined; width: number; onOpen: (c: Charger) => void; /** charge at this charger of the list */ onCharge: (i: number) => void; told: string[]; onTell: (id: string) => void; onDirections: (c: Charger) => void }) {
  // the width of the Start button, to keep the name and place clear of it
  const [startW, setStartW] = React.useState(104);
  // one card for each place; its chargers are picked inside the card
  const groups = places(list);
  const gi = Math.max(0, groups.findIndex((g) => g.includes(at)));
  const right = size.tap + space.s;
  return (
    <View style={{ paddingBottom: space.l }}>
      <Pager count={groups.length} at={gi} onAt={(i) => onAt(firstOf(list, groups[i]))} width={width}>
        {(i) => {
          const g = groups[i];
          const x = list[i === gi ? at : firstOf(list, g)];
          const many = g.length > 1;
          const away = kmText(km(x));
          const mins = drive(x);
          const below = belowOf(x);
          // room for the direction button beside the name: wider once it reads Start
          const way = routed?.(x) ?? null;
          const room = way === "ready" ? startW + space.s : right;
          return (
            <View style={{ width }}>
            <Press label={`${x.site}, ${x.label}, ${stateText(x)}. Open`} buzz={false} onPress={() => onOpen(x)}>
              <View style={{ padding: pad, paddingBottom: space.l }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: room }}>
                  {x.private ? <Lock size={16} color={color.text2} /> : null}
                  <T s="title3" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.site}
                  </T>
                </View>
                <T s="footnote" c={color.text2} numberOfLines={1} style={{ marginTop: 2, paddingRight: room }}>
                  {many ? [x.area, countText(g.map((j) => list[j]))].filter(Boolean).join(" · ") : placeText(x)}
                </T>
                {/* the price, and one line under it; with nothing to say the price stands in the middle of the same space */}
                <View style={{ height: BODY, justifyContent: "center", gap: space.s }}>
                  <Price c={x} />
                  {below ? <Extras c={x} told={told.includes(x.id)} /> : null}
                </View>
              </View>
            </Press>
              {/* the way there: only the icon. It is part of the place, so it slides with it and stays still when a charger is slid */}
              <View style={{ position: "absolute", top: pad - 6, right: pad - 6 }}>
                {way === "ready" ? (
                  <Press label={`Start driving to ${x.site} in Google Maps`} onPress={() => onDirections(x)}>
                    <View onLayout={(e) => setStartW(Math.ceil(e.nativeEvent.layout.width))} style={{ height: size.tap, paddingHorizontal: 14, borderRadius: size.tap / 2, flexDirection: "row", alignItems: "center", gap: space.s, backgroundColor: color.fill, borderWidth: 0.5, borderColor: color.line }}>
                      <Navigation size={19} strokeWidth={1.75} color={color.text} />
                      <Turns words={["Start", ...roadText]} />
                    </View>
                  </Press>
                ) : (
                  <Press label={`Show the way to ${x.site}${mins ? `, ${minWords(mins)} by car` : ""}${away ? `, ${away}` : ""}`} onPress={() => onDirections(x)}>
                    <View style={{ width: size.tap, height: size.tap, borderRadius: size.tap / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.fill, borderWidth: 0.5, borderColor: color.line }}>
                      {way === "loading" ? <ActivityIndicator size="small" color={color.text} /> : <Navigation size={19} strokeWidth={2} color={color.text} />}
                    </View>
                  </Press>
                )}
              </View>
            </View>
          );
        }}
      </Pager>
      <Buttons key={gi} g={groups[gi]} list={list} at={at} onAt={onAt} width={width} told={told} onTell={onTell} onCharge={onCharge} />
      {/* dots only, like iOS: at most 7, sliding along with the place; the outer ones smaller when there are more on that side */}
      <View accessible accessibilityLabel={`Place ${gi + 1} of ${groups.length}`} style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: space.l, height: 7 }}>
        {(() => {
          const n = groups.length;
          const span = Math.min(7, n);
          const from = Math.max(0, Math.min(gi - 3, n - span));
          return groups.slice(from, from + span).map((g, k) => {
            const i = from + k;
            const edge = (k === 0 && from > 0) || (k === span - 1 && from + span < n);
            const d = i === gi ? 7 : edge ? 4 : 6;
            return <View key={list[g[0]].id} style={{ width: d, height: d, borderRadius: 4, backgroundColor: i === gi ? color.text : color.ring }} />;
          });
        })()}
      </View>
    </View>
  );
}
