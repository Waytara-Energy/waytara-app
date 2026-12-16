import * as React from "react";
import { ScrollView, View } from "react-native";
import { Bell, BellRing, CalendarPlus, Heart, Lock, Navigation, Star } from "lucide-react-native";
import { Button, Circle, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { T } from "@/ui/text";
import { color, pad, size, space } from "@/ui/tokens";
import { kmText, rupees, stateText, type Charger } from "@/data/chargers";

const DOT = { free: color.greenText, busy: color.amber, off: color.text3 };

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
  if (c.allowance)
    return (
      <View style={{ height: 76, justifyContent: "center" }}>
        <T s="title2" center style={{ fontSize: 30, lineHeight: 38 }}>
          Free for you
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

export function Extras({ c }: { c: Charger }) {
  const text = c.allowance ?? c.offer;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 20 }}>
      {c.rating ? (
        <>
          <Star size={14} color={color.amber} fill={color.amber} />
          <T s="footnote">
            {c.rating.avg.toFixed(1)} ({c.rating.count} reviews)
          </T>
        </>
      ) : null}
      {text ? (
        <T s="footnote" c={color.text2}>
          {c.rating ? "· " : ""}
          {text}
        </T>
      ) : null}
      {c.rating || text ? null : (
        <T s="footnote" c={color.text2}>
          {c.hours}
        </T>
      )}
    </View>
  );
}

/** What can be done with this charger now: charge, be told when it is free, or nothing while it is offline. */
export function ChargeButton({ c, told, charging, onTell, onCharge }: { c: Charger; told: boolean; charging?: boolean; onTell: () => void; onCharge: () => void }) {
  if (charging) return <Button title="You are charging now" disabled style={{ flex: 1 }} />;
  if (c.state === "free") return <Button title={`Charge · ${c.kw} kW`} onPress={onCharge} style={{ flex: 1 }} />;
  if (c.state === "busy") return <Button title={told ? "Alert is on" : "Notify me"} icon={told ? BellRing : Bell} quiet onPress={onTell} style={{ flex: 1 }} />;
  return <Button title="Offline now" disabled style={{ flex: 1 }} />;
}

/** The chargers in the glass card: swipe, or the arrows over the card. The glass stays, what is in it slides. */
export function ChargersStep({ list, at, onAt, km, width, favs, onFav, onOpen, onCharge, onBook, told, onTell, onDirections }: { list: Charger[]; at: number; onAt: (i: number) => void; km: (c: Charger) => number; width: number; favs: string[]; onFav: (id: string) => void; onOpen: (c: Charger) => void; onCharge: () => void; onBook: () => void; told: string[]; onTell: (id: string) => void; onDirections: (c: Charger) => void }) {
  const pager = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const seen = React.useRef(at);
  React.useEffect(() => {
    if (seen.current === at) return;
    // to a neighbour it slides; further away (picked in search) it jumps, so it does not stop at the cards in between
    const near = Math.abs(seen.current - at) === 1;
    seen.current = at;
    pager.current?.scrollTo({ x: at * width, animated: near });
  }, [at, width]);
  const [start] = React.useState({ x: at * width, y: 0 });
  // not every platform takes the first offset from contentOffset, so it is set once the cards are laid out
  const placed = React.useRef(false);
  const c = list[at];
  const fav = favs.includes(c.id);
  return (
    <View style={{ paddingBottom: space.l }}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={start}
        onContentSizeChange={() => {
          if (placed.current) return;
          placed.current = true;
          pager.current?.scrollTo({ x: seen.current * width, animated: false });
        }}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const x = e.nativeEvent.contentOffset.x;
          const i = Math.round(x / width);
          if (i === seen.current || i < 0 || i >= list.length || Math.abs(x - i * width) > width * 0.12) return;
          seen.current = i;
          haptic.pick();
          onAt(i);
        }}
      >
        {list.map((x) => (
          <Press key={x.id} label={`${x.site}, ${x.label}, ${stateText(x)}. Open`} buzz={false} onPress={() => onOpen(x)} style={{ width }}>
            <View style={{ padding: pad, paddingBottom: space.l }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: 36 }}>
                {x.private ? <Lock size={16} color={color.text2} /> : null}
                <T s="title3" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {x.site}
                </T>
                <T s="title3" c={color.text2} numberOfLines={1} style={{ fontFamily: "Poppins_400Regular", flexShrink: 0 }}>
                  · {kmText(km(x))}
                </T>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.m, marginTop: 2 }}>
                <T s="footnote" c={color.text2} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {x.label}, {x.area}
                </T>
                <State c={x} />
              </View>
              <View style={{ height: space.l }} />
              <Price c={x} />
              <View style={{ height: space.s }} />
              <Extras c={x} />
            </View>
          </Press>
        ))}
      </ScrollView>
      <View style={{ position: "absolute", top: pad - 10, right: pad - 12 }}>
        <Press label={fav ? "Remove from favourites" : "Add to favourites"} selected={fav} onPress={() => onFav(c.id)}>
          <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
            <Heart size={22} strokeWidth={1.75} color={fav ? "#FB7185" : color.text} fill={fav ? "#FB7185" : "none"} />
          </View>
        </Press>
      </View>
      <View style={{ flexDirection: "row", gap: space.m, paddingHorizontal: space.l }}>
        {c.state === "off" ? null : <Circle icon={CalendarPlus} label="Book a time" onPress={onBook} inCard at={52} />}
        <ChargeButton c={c} told={told.includes(c.id)} onTell={() => onTell(c.id)} onCharge={onCharge} />
        <Circle icon={Navigation} label="Directions" onPress={() => onDirections(c)} inCard at={52} />
      </View>
      <View accessible accessibilityLabel={`Charger ${at + 1} of ${list.length}`} style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: space.l }}>
        {list.map((x, i) => (
          <View key={x.id} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === at ? color.text : "rgba(255,255,255,0.32)" }} />
        ))}
      </View>
    </View>
  );
}
