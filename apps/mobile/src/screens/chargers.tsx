import { ScrollView, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import Svg, { Circle as Ring } from "react-native-svg";
import { Ban, Bell, BellRing, CalendarPlus, Clock3, CloudOff, Heart, Lock, Navigation, Plug, Star, Wrench, Zap, type LucideIcon } from "lucide-react-native";
import { Button, Circle, Press } from "@/ui/buttons";
import { Pager } from "@/ui/pager";
import { T } from "@/ui/text";
import { color, pad, size, space } from "@/ui/tokens";
import { kmText, placeText, plugText, rupees, stateText, type Charger, type Down } from "@/data/chargers";
import { LIVE } from "@/data/live/on";

const DOT = { free: color.greenText, busy: color.amber, off: color.text3 };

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

/** The chargers of one place as small buttons: the state's dot, an icon for AC or DC, and the power; the name is only read out. The chosen one is white. */
function Pick({ g, list, at, onAt }: { g: number[]; list: Charger[]; at: number; onAt: (i: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }} style={{ marginHorizontal: -pad }}>
      {g.map((i) => {
        const x = list[i];
        const on = i === at;
        return (
          <Press key={x.id} label={`${x.label}, ${x.kw} kilowatts, ${stateText(x)}`} selected={on} onPress={() => onAt(i)}>
            <View style={{ height: 40, paddingHorizontal: space.m, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? color.text : color.fill }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: DOT[x.state] }} />
              {x.current === "DC" ? <Zap size={15} strokeWidth={2} color={on ? "#000000" : color.text} /> : <Plug size={15} strokeWidth={2} color={on ? "#000000" : color.text} />}
              <T s="footnote" c={on ? "#000000" : color.text} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_500Medium" }}>
                {[x.current, x.kw && `${x.kw} kW`].filter(Boolean).join(" · ")}
              </T>
            </View>
          </Press>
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

export function Price({ c }: { c: Charger }) {
  if (c.allowance || c.noPrice)
    return (
      <View style={{ height: 76, justifyContent: "center" }}>
        <T s="title2" center style={{ fontSize: 30, lineHeight: 38 }}>
          {!c.allowance ? "No price yet" : c.free?.from === "family" ? "Family account" : "Free for you"}
        </T>
      </View>
    );
  return (
    <View accessible accessibilityLabel={`${rupees(c.price)} per kilowatt hour${c.was ? `, was ${rupees(c.was)}` : ""}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, height: 76 }}>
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
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 20 }}>
      {c.rating ? (
        <>
          <Star size={14} color={color.amber} fill={color.amber} />
          <T s="footnote">
            {c.rating.avg.toFixed(1)} ({c.rating.count} {c.rating.count === 1 ? "review" : "reviews"})
          </T>
        </>
      ) : null}
      <T s="footnote" c={color.text2}>
        {[c.rating ? "·" : "", text ?? (c.plug ? `${c.current}, ${plugText(c)}` : c.update)].filter(Boolean).join(" ")}
      </T>
    </View>
  );
}

/** What can be done with this charger now: charge, be told when it is free, or nothing while it does not work. The button says the state, too. */
export function ChargeButton({ c, told, charging, onTell, onCharge }: { c: Charger; told: boolean; charging?: boolean; onTell: () => void; onCharge: () => void }) {
  if (charging) return <Button title="You are charging now" disabled style={{ flex: 1 }} />;
  if (c.state === "free") return <Button title={["Available", c.kw && `${c.kw} kW`].filter(Boolean).join(" · ")} label={`Available${c.kw ? `, ${c.kw} kilowatts` : ""}. Charge here`} onPress={onCharge} style={{ flex: 1 }} />;
  // the server cannot tell anybody yet when a charger is free
  if (c.state === "busy" && !LIVE) return <Button title={told ? "Alert is on" : "Notify me"} icon={told ? BellRing : Bell} quiet onPress={onTell} style={{ flex: 1 }} />;
  return <Button title={stateText(c)} disabled style={{ flex: 1 }} />;
}

/** The chargers in the glass card: swipe, or the arrows over the card. The glass stays, what is in it slides. */
export function ChargersStep({ list, at, onAt, km, width, favs, onFav, onOpen, onCharge, onBook, told, onTell, onDirections }: { list: Charger[]; at: number; onAt: (i: number) => void; km: (c: Charger) => number; width: number; favs: string[]; onFav: (id: string) => void; onOpen: (c: Charger) => void; onCharge: () => void; onBook: () => void; told: string[]; onTell: (id: string) => void; onDirections: (c: Charger) => void }) {
  const c = list[at];
  // one card for each place; its chargers are picked inside the card
  const groups = places(list);
  const gi = Math.max(0, groups.findIndex((g) => g.includes(at)));
  const fav = favs.includes(c.id);
  const bookable = c.state !== "off" && c.bookable !== false;
  // a swipe up on the card opens it, like a sheet
  const up = Gesture.Pan()
    .activeOffsetY(-12)
    .failOffsetX([-20, 20])
    .onEnd((e) => {
      if (e.translationY < -40 || e.velocityY < -600) runOnJS(onOpen)(c);
    });
  return (
    <GestureDetector gesture={up}>
    <View style={{ paddingBottom: space.l }}>
      <Pager count={groups.length} at={gi} onAt={(i) => onAt(firstOf(list, groups[i]))} width={width}>
        {(i) => {
          const g = groups[i];
          const x = list[i === gi ? at : firstOf(list, g)];
          const many = g.length > 1;
          return (
            <Press label={`${x.site}, ${x.label}, ${stateText(x)}. Open`} buzz={false} onPress={() => onOpen(x)} style={{ width }}>
              <View style={{ padding: pad, paddingBottom: space.l }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: bookable ? 80 : 36 }}>
                  {x.private ? <Lock size={16} color={color.text2} /> : null}
                  <T s="title3" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {x.site}
                  </T>
                  <T s="title3" c={color.text2} numberOfLines={1} style={{ fontFamily: "Poppins_400Regular", flexShrink: 0 }}>
                    {kmText(km(x)) && `· ${kmText(km(x))}`}
                  </T>
                </View>
                <T s="footnote" c={color.text2} numberOfLines={1} style={{ marginTop: 2, paddingRight: bookable ? 80 : 36 }}>
                  {many ? [x.area, countText(g.map((j) => list[j]))].filter(Boolean).join(" · ") : placeText(x)}
                </T>
                <View style={{ height: space.l }} />
                <Price c={x} />
                <View style={{ height: space.s }} />
                <Extras c={x} />
                {many ? (
                  <View style={{ marginTop: space.l }}>
                    <Pick g={g} list={list} at={i === gi ? at : firstOf(list, g)} onAt={onAt} />
                  </View>
                ) : null}
              </View>
            </Press>
          );
        }}
      </Pager>
      <View style={{ position: "absolute", top: pad - 10, right: pad - 12, flexDirection: "row" }}>
        <Press label={fav ? "Remove from favourites" : "Add to favourites"} selected={fav} onPress={() => onFav(c.id)}>
          <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
            <Heart size={22} strokeWidth={1.75} color={fav ? "#FB7185" : color.text} fill={fav ? "#FB7185" : "none"} />
          </View>
        </Press>
        {bookable ? (
          <Press label="Book a time" onPress={onBook}>
            <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
              <CalendarPlus size={22} strokeWidth={1.75} color={color.text} />
            </View>
          </Press>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: space.m, paddingHorizontal: space.l }}>
        <ChargeButton c={c} told={told.includes(c.id)} onTell={() => onTell(c.id)} onCharge={onCharge} />
        <Circle icon={Navigation} label="Directions" onPress={() => onDirections(c)} inCard at={52} />
      </View>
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
    </GestureDetector>
  );
}
