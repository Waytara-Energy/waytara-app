import * as React from "react";
import { Dimensions, Keyboard, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeInDown, FadeOut, runOnJS, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, BellOff, CalendarPlus, Clock, Heart, Info, LifeBuoy, MapPin, Navigation, SquarePen, Star, Tag, type LucideIcon } from "lucide-react-native";
import { router } from "expo-router";
import { clockText, DAY_NAME } from "@/data/manage";
import { FACILITY } from "@/ui/facility";
import { hoursText, kmText, placeText, rupees, stateText, waitText, type Charger, type Review } from "@/data/chargers";
import type { Charge } from "@/data/store";
import { Button, Circle, Press } from "@/ui/buttons";
import { T } from "@/ui/text";
import { bgAlpha, color, edge, pad, radius, size, space, widest } from "@/ui/tokens";
import { ChargeButton, Price, toneOf } from "./chargers";
import { isPlug, PlugIcon } from "@/ui/plug-face";
import { KindIcon, kindOf } from "@/ui/charger-kind";
import { Photos } from "./photos";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Props {
  c: Charger;
  /** all chargers of the place, with this one */
  place: Charger[];
  /** another charger of the place chosen: the Charge button is for it */
  onPick: (x: Charger) => void;
  km: number;
  fav: boolean;
  onFav: () => void;
  onClose: () => void;
  onCharge: () => void;
  onBook: () => void;
  told: boolean;
  onTell: () => void;
  charging: boolean;
  onDirections: () => void;
  /** the own charges: what was rated here is shown with the reviews */
  charges: Charge[];
  /** stars (and a few words) for one of the driver's own charges */
  onRate?: (charge: string, stars: number, text?: string) => void;
  /** a review of the place without a charge there; true when saved */
  onReview?: (charger: string, stars: number, text?: string) => Promise<boolean>;
  /** open over the whole screen; otherwise over half of it, with the map above, like Apple Maps */
  tall: boolean;
  onTall: (tall: boolean) => void;
  /** over the whole screen with no card around it: black, the buttons float over a fade at the bottom; how much the phone's own bar takes */
  bare?: number;
  /** on the page: room above the content for the header, so the content scrolls under the fade */
  head?: number;
  /** in the page: how high the photos are, so the first row of connectors ends just over the buttons */
  photos?: number;
  /** minutes by car, when known */
  mins?: number;
  /** the page is scrolled away from its top (the header then fades the page under it) */
  onScrolled?: (away: boolean) => void;
}

/** The swipes on the top part: up makes the card tall, down makes it half again and then small. */
const drag = (tall: boolean, onTall: (t: boolean) => void, onClose: () => void) =>
  Gesture.Pan()
    .activeOffsetY([-12, 12])
    .failOffsetX([-24, 24])
    .onEnd((e) => {
      // one swipe up: the whole screen; one swipe down: the small card again
      if (e.translationY < -40 || e.velocityY < -600) {
        if (!tall) runOnJS(onTall)(true);
      } else if (e.translationY > 56 || e.velocityY > 600) runOnJS(onClose)();
    });

/**
 * One charger in full, in the card over the map: it grows out of the small card instead of opening a screen. The top stays (name, distance,
 * favourite, book, close), the middle scrolls, the buttons stay at the bottom. A swipe down on the top, the close button or Android's back
 * makes it small again.
 */
export function DetailCard({ bare, head, photos, mins, onScrolled, c, place, onPick, km, fav, onFav, onClose, onCharge, onBook, told, onTell, charging, onDirections, charges, tall, onTall, onRate, onReview }: Props) {
  // only when the owner turned booking on for this charger
  const bookable = c.state !== "off" && c.bookable === true;
  // a plug that is not free, pressed: a card at the bottom about it, with Notify, Book and Close
  const [about, setAbout] = React.useState<string | null>(null);
  const shown = about ? (place.find((x) => x.id === about) ?? null) : null;
  return (
    <View style={{ flex: 1 }}>
      {shown ? <PlugAbout x={shown} told={told && shown.id === c.id} onTell={onTell} onBook={shown.state !== "off" && shown.bookable === true ? onBook : undefined} onClose={() => setAbout(null)} /> : null}
      {bare === undefined ? <GestureDetector gesture={drag(tall, onTall, onClose)}>
        <View style={{ paddingTop: space.s, paddingHorizontal: pad, paddingBottom: space.m }}>
          {bare === undefined ? (
            <Press label="Open the charger over the whole screen" onPress={() => onTall(true)} buzz={false} style={{ alignSelf: "center", paddingVertical: space.xs, paddingHorizontal: space.xl }}>
              <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: color.ring }} />
            </Press>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, marginTop: space.s }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T s="title3" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>
                  {c.site}
                </T>
                {kmText(km) ? (
                  <T s="title3" c={color.text2} numberOfLines={1} style={{ fontFamily: "Poppins_400Regular", flexShrink: 0 }}>
                    · {kmText(km)}
                  </T>
                ) : null}
              </View>
              <T s="footnote" c={color.text2} numberOfLines={1}>
                {placeText(c)}
              </T>
            </View>
            <Icon icon={Heart} label={fav ? "Remove from favourites" : "Add to favourites"} on={fav} tint={fav ? "#FB7185" : undefined} onPress={onFav} />
            {bookable ? <Icon icon={CalendarPlus} label="Book a time" onPress={onBook} /> : null}
          </View>
        </View>
      </GestureDetector> : null}
      <Sheet c={c} onRate={onRate} onReview={onReview} bare={bare !== undefined} onScrolled={onScrolled} photos={photos} mins={mins} km={km} place={place} onPick={(x) => { onPick(x); if (toneOf(x) || x.state !== "free") setAbout(x.id); }} charges={charges} tall={tall} onDown={onClose} onUp={() => onTall(true)} room={bare === undefined ? space.l : 120 + bare} head={head ?? 0} />
      {bare === undefined ? (
        <View style={{ flexDirection: "row", gap: space.m, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, borderTopWidth: 0.5, borderTopColor: color.line }}>
          <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} price />
          <Drive km={km} onPress={onDirections} inCard />
        </View>
      ) : (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <LinearGradient pointerEvents="none" colors={[bgAlpha(0), bgAlpha(0.92), color.bg, color.bg]} locations={[0, 0.3, 0.5, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: pad, paddingTop: space.xxl, paddingBottom: bare + space.m }}>
            <Circle icon={Heart} label={fav ? "Remove from favourites" : "Add to favourites"} on={fav} tint={fav ? "#FB7185" : undefined} onPress={onFav} at={52} />
            {bookable ? <Circle icon={CalendarPlus} label="Book a time" onPress={onBook} at={52} /> : null}
            <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} price />
            <Drive km={km} onPress={onDirections} />
          </View>
        </View>
      )}
    </View>
  );
}

/** One plug that is not free: what it is, why it cannot be used now and when it can, with Notify, Book and Close. */
function PlugAbout({ x, told, onTell, onBook, onClose }: { x: Charger; told: boolean; onTell: () => void; onBook?: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const k = toneOf(x) ?? (x.state === "busy" ? "inUse" : undefined);
  const ink = k === "inUse" ? color.amber : k === "service" ? color.service : color.text3;
  const now =
    k === "inUse"
      ? x.freeInMin
        ? `In use. Free in about ${waitText(x.freeInMin)}.`
        : x.plugged
          ? "A car is plugged in."
          : "In use now."
      : x.state === "off" && x.down === "maintenance"
        ? `Under maintenance.${x.back ? ` ${x.back}.` : ""}`
        : x.state === "off"
          ? "Offline. It cannot be used right now."
          : stateText(x);
  const canTell = k === "inUse" || k === "service";
  const when = k === "service" ? "it is working again" : "it is free";
  const then = canTell ? (told ? `We will tell you when ${when}.` : `Turn on Notify to hear when ${when}.`) : "";
  // after the card has gone, so what runs can open its own page
  const then_ = (run: () => void) => () => {
    onClose();
    setTimeout(run, 120);
  };
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={{ flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: color.scrim }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <Animated.View entering={FadeInDown.duration(240)} accessibilityViewIsModal style={{ width: "100%", maxWidth: widest.card + edge * 2, paddingHorizontal: edge, paddingBottom: insets.bottom + edge }}>
          <View style={{ padding: pad, paddingBottom: space.l, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: color.well, borderWidth: 1.5, borderColor: ink }}>
                {x.plug && isPlug(x.plug) ? <PlugIcon plug={x.plug} at={38} /> : <KindIcon kind={kindOf(x)} at={36} ink={color.text} />}
              </View>
              <View style={{ flex: 1 }}>
                <T s="title3" accessibilityRole="header" numberOfLines={1}>
                  {x.plug || x.label}
                </T>
                <T s="footnote" c={color.text2} numberOfLines={1}>
                  {[x.label !== x.plug ? x.label : null, x.current && !x.label.split(" · ").includes(x.current) ? x.current : null, x.kw && `${x.kw} kW`].filter(Boolean).join(" · ")}
                </T>
              </View>
              {/* its price per kWh */}
              {x.noPrice ? null : x.allowance ? (
                <T s="footnote" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>Free</T>
              ) : (
                <View accessible accessibilityLabel={`${rupees(x.price)} per kilowatt hour`} style={{ flexDirection: "row", alignItems: "baseline", gap: 2 }}>
                  <T s="title2" style={{ fontFamily: "Poppins_700Bold", fontVariant: ["tabular-nums"] }}>{rupees(x.price)}</T>
                  <T s="footnote" c={color.text2}>/kWh</T>
                </View>
              )}
            </View>
            <T s="headline" c={ink} style={{ marginTop: space.l }}>
              {now}
            </T>
            {then ? (
              <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
                {then}
              </T>
            ) : null}
            {/* two buttons side by side; with three, Notify on its own line over Book and Close */}
            <View style={{ flexDirection: canTell && onBook ? "column" : "row", gap: space.m, marginTop: space.xl }}>
              {canTell ? <Button tone={k === "service" ? "service" : "inUse"} title={told ? (onBook ? "Turn the alert off" : "Alert off") : onBook ? "Notify me" : "Notify"} icon={told ? BellOff : Bell} onPress={then_(onTell)} style={canTell && onBook ? undefined : { flex: 1 }} /> : null}
              <View style={{ flexDirection: "row", gap: space.m, flex: canTell && onBook ? undefined : 1 }}>
                {onBook ? <Button title="Book a time" icon={CalendarPlus} quiet onPress={then_(onBook)} style={{ flex: 1 }} /> : null}
                <Button title="Close" quiet onPress={onClose} style={{ flex: 1 }} />
              </View>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** A plain icon on the card, 44 pt to press: the heart and the calendar. */
function Icon({ icon: Glyph, label, on, tint, onPress }: { icon: LucideIcon; label: string; on?: boolean; tint?: string; onPress: () => void }) {
  return (
    <Press label={label} selected={on} onPress={onPress}>
      <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
        <Glyph size={22} strokeWidth={1.75} color={tint ?? color.text} fill={on && tint ? tint : "none"} />
      </View>
    </Press>
  );
}

const Heading = ({ children }: { children: string }) => (
  <T s="headline" accessibilityRole="header" style={{ marginTop: space.xl, marginBottom: space.m }}>
    {children}
  </T>
);

/** What the card says about one charger, in this order: pictures, the price and the charger, what is around it, offers, hours, reviews. */
const Sheet = React.memo(function Sheet({ c, bare, onScrolled, photos, mins, km, place, onPick, charges, tall, onDown, onUp, room, head, onRate, onReview }: { c: Charger; onRate?: (charge: string, stars: number, text?: string) => void; onReview?: (charger: string, stars: number, text?: string) => Promise<boolean>; /** a page of its own: closed with Back, not by a pull */ bare?: boolean; onScrolled?: (away: boolean) => void; photos?: number; mins?: number; km: number; place: Charger[]; onPick: (x: Charger) => void; charges: Charge[]; tall: boolean; onDown: () => void; onUp: () => void; /** empty space at the end, so nothing stays under the buttons */ room: number; /** empty space at the top, under the header, so the page can scroll under it */ head: number }) {
  // a pull down anywhere in the card makes it smaller, when what is in it is scrolled to the top; a push up while it is half high makes it tall
  const top = useSharedValue(true);
  const began = useSharedValue(true);
  const native = Gesture.Native();
  const pull = Gesture.Pan()
    .activeOffsetY([-16, 16])
    .failOffsetX([-24, 24])
    .simultaneousWithExternalGesture(native)
    .onBegin(() => {
      began.value = top.value;
    })
    .onEnd((e) => {
      if (began.value && (e.translationY > 70 || e.velocityY > 800)) runOnJS(onDown)();
      else if (!tall && (e.translationY < -50 || e.velocityY < -800)) runOnJS(onUp)();
    });
  const own = charges.filter((x) => x.c.id === c.id && x.stars).map((x): Review => ({ name: "You", stars: x.stars!, days: Math.floor((Date.now() - x.end) / 86_400_000), text: x.review ?? "" }));
  // the server's list has the own one in it, too
  const reviews = [...own, ...(c.reviews ?? []).filter((r) => !own.some((o) => o.text && o.text === r.text && o.stars === r.stars))];
  const notes = [c.back, c.update].filter(Boolean);
  // the keyboard covers the page (the window does not shrink): leave room for it, and bring the review box up above it
  const scroller = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = React.useRef(0);
  const [kb, setKb] = React.useState(0);
  const [row, setRow] = React.useState(0);
  const kbNow = React.useRef(0);
  const box = React.useRef<React.ComponentRef<typeof View>>(null);
  const lift = React.useCallback(() => {
    box.current?.measureInWindow((_x, y, _w, h) => {
      const over = y + h - (Dimensions.get("window").height - kbNow.current - space.xl);
      if (over > 0) scroller.current?.scrollTo({ y: offset.current + over, animated: true });
    });
  }, []);
  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      kbNow.current = e.endCoordinates.height;
      setKb(e.endCoordinates.height);
      setTimeout(lift, 50);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      kbNow.current = 0;
      setKb(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [lift]);
  return (
    <GestureDetector gesture={bare ? native : Gesture.Simultaneous(pull, native)}>
    <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" indicatorStyle="white" scrollEventThrottle={16} onScroll={(e) => {
      offset.current = e.nativeEvent.contentOffset.y;
      const at = e.nativeEvent.contentOffset.y <= 2;
      if (at !== top.value) onScrolled?.(!at);
      top.value = at;
    }} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: head, paddingBottom: room + kb }}>
      {photos ? <View style={{ height: space.m }} /> : null}
      <Photos c={c} tall={photos} />
      <View style={{ paddingHorizontal: space.s }}>
        <View style={{ height: space.s }} />
        {/* the price is in the Charge button at the bottom; only free or unpriced chargers say so here */}
        {c.allowance || c.noPrice ? <Price c={c} left={!!photos} /> : null}
        {c.allowance ? (
          <T s="footnote" c={color.text2} center>
            {c.allowance}
          </T>
        ) : null}

        {place.length ? (
          <>
            {/* four plugs a row, all the same width; a shorter last row stays in the middle */}
            <View accessibilityLabel="Connectors here" onLayout={(e) => setRow(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.s, marginTop: space.xl }}>
              {place.map((x) => {
                const on = x.id === c.id;
                // the state in colour, on the dot and the border: green free, amber in use, blue maintenance, grey offline
                const k = toneOf(x) ?? (x.state === "busy" ? "inUse" : undefined);
                const tone = k === "inUse" ? color.inUse : k === "service" ? color.service : k === "fault" ? color.fault : x.state === "off" ? color.text3 : color.greenText;
                const tint = k === "inUse" ? "rgba(233,185,73,0.12)" : k === "service" ? "rgba(91,155,240,0.14)" : k === "fault" ? "rgba(239,68,68,0.12)" : x.state === "off" ? color.fill : color.greenFill;
                return (
                  <Press key={x.id} label={`${x.label}, ${[x.plug, x.current, x.kw && `${x.kw} kilowatts`].filter(Boolean).join(", ")}, ${stateText(x)}`} selected={on} onPress={() => onPick(x)}>
                    <View style={{ alignItems: "center", gap: space.xs, paddingVertical: space.m, paddingHorizontal: space.xs, width: row ? (row - space.s * 3) / 4 : 80, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: on ? tint : color.well, borderWidth: on ? 1.5 : 1, borderColor: on ? tone : `${tone}66` }}>
                      <View style={{ position: "absolute", top: space.s, right: space.s, width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
                      {x.plug && isPlug(x.plug) ? <PlugIcon plug={x.plug} at={36} /> : <KindIcon kind={kindOf(x)} at={36} ink={color.text} />}
                      <T s="footnote" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                        {x.plug || x.current}
                      </T>
                      <T s="caption" c={color.text2} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                        {[x.current, x.kw && `${x.kw} kW`].filter(Boolean).join(" · ")}
                      </T>
                    </View>
                  </Press>
                );
              })}
            </View>
          </>
        ) : null}

        {c.bands?.length && !c.allowance && !c.noPrice ? (
          // peak and off-peak: the price of each time of day, and the usual one outside them (all before GST)
          <View accessibilityRole="summary" style={{ marginTop: space.xxl, padding: space.l, gap: space.s, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.well, borderWidth: 0.5, borderColor: color.line }}>
            <T s="footnote" c={color.text2} style={{ fontFamily: "Poppins_600SemiBold" }}>
              Price by time of day
            </T>
            {c.bands.map((b, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
                <Clock size={15} color={b.price > (c.usualPrice ?? c.price) ? color.amber : color.greenText} />
                <T s="footnote" style={{ flex: 1 }} numberOfLines={1}>
                  {`${DAY_NAME[b.days]}, ${clockText(b.from)} to ${clockText(b.to)}`}
                </T>
                <T s="footnote" style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>{`₹${b.price}/kWh`}</T>
              </View>
            ))}
            {c.usualPrice ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
                <Clock size={15} color={color.text3} />
                <T s="footnote" c={color.text2} style={{ flex: 1 }}>
                  Other times
                </T>
                <T s="footnote" c={color.text2} style={{ fontVariant: ["tabular-nums"] }}>{`₹${c.usualPrice}/kWh`}</T>
              </View>
            ) : null}
          </View>
        ) : null}

        {c.facilities.length ? (
          <>
            {/* what is there while the car charges: one quiet panel, the icons spread evenly, with a divider between them */}
            <View accessibilityRole="summary" accessibilityLabel={`At this place: ${c.facilities.slice(0, 5).map((f) => FACILITY[f][1]).join(", ")}`} style={{ flexDirection: "row", alignItems: "stretch", marginTop: space.xxl, marginBottom: space.l, paddingVertical: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.well, borderWidth: 0.5, borderColor: color.line }}>
              {c.facilities.slice(0, 5).map((f, i) => {
                const [Glyph, name] = FACILITY[f];
                return (
                  <View key={f} style={{ flex: 1, alignItems: "center", gap: 8, borderLeftWidth: i ? 0.5 : 0, borderLeftColor: color.line }}>
                    <Glyph size={22} strokeWidth={1.6} color={color.greenText} />
                    <T s="caption" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_500Medium" }}>
                      {name}
                    </T>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {notes.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, marginTop: space.s, marginBottom: space.l, paddingHorizontal: space.m, paddingVertical: 10, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.amberFill }}>
            <Info size={16} color={color.amber} />
            <T s="footnote" style={{ flex: 1 }}>
              {notes.join(". ")}
            </T>
          </View>
        ) : null}

        {c.offers?.length ? (
          <>
            <Heading>Offers</Heading>
            <View style={{ gap: space.s }}>
              {c.offers.map((o) => (
                <View key={o.title} style={{ flexDirection: "row", gap: space.m, padding: space.m, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.greenFill }}>
                  <Tag size={18} color={color.greenText} />
                  <View style={{ flex: 1 }}>
                    <T s="subhead" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
                      {o.title}
                    </T>
                    <T s="footnote" c={color.text2}>
                      {o.text}
                    </T>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}

        <Heading>Timings</Heading>
        <View style={{ gap: 2 }}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = new Date();
              d.setDate(d.getDate() + i);
              const on = i === 0;
              return (
                <View key={i} accessible style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 36, alignItems: "center", paddingHorizontal: space.m, borderRadius: 12, borderCurve: "continuous", backgroundColor: on ? color.greenFill : "transparent" }}>
                  <T s="footnote" c={on ? color.greenText : color.text2} style={{ fontFamily: on ? "Poppins_600SemiBold" : "Poppins_400Regular" }}>
                    {on ? `Today, ${d.getDate()} ${d.toLocaleString("en-IN", { month: "short" })}` : DAYS[d.getDay()]}
                  </T>
                  <T s="footnote" c={on ? color.text : color.text2} style={{ fontFamily: on ? "Poppins_600SemiBold" : "Poppins_400Regular" }}>
                    {hoursText(c, d.getDay())}
                  </T>
                </View>
              );
            })}
        </View>

        <Heading>Reviews</Heading>
        <Reviews c={c} list={reviews} mine={charges.find((x) => (x.c.siteId ?? x.c.site) === (c.siteId ?? c.site)) ?? null} onRate={onRate} onReview={onReview} box={box} onWrite={lift} />

        {c.note ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 52, marginTop: space.l, borderTopWidth: 0.5, borderTopColor: color.line }}>
            <MapPin size={18} strokeWidth={1.75} color={color.text2} />
            <T s="subhead" style={{ flex: 1 }}>
              {c.note}
            </T>
          </View>
        ) : null}
      </View>
    </ScrollView>
    </GestureDetector>
  );
});

const Stars = ({ n, at = 12 }: { n: number; at?: number }) => (
  <View accessible accessibilityLabel={`${n} of 5 stars`} style={{ flexDirection: "row", gap: 1 }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={at} strokeWidth={1.5} color={i <= n ? color.amber : color.text3} fill={i <= n ? color.amber : "none"} />
    ))}
  </View>
);

const ago = (days: number) => (days < 1 ? "Today" : days === 1 ? "Yesterday" : days < 14 ? `${days} days ago` : `${Math.floor(days / 7)} weeks ago`);

/** The average with how many gave how much, and what drivers wrote. */
function Reviews({ c, list, mine, onRate, onReview, box, onWrite }: { /** the box and the button, so the page can bring them above the keyboard */ box?: React.RefObject<React.ComponentRef<typeof View> | null>; onWrite?: () => void; c: Charger; list: Review[]; /** the driver's last charge here, if any */ mine: Charge | null; onRate?: (charge: string, stars: number, text?: string) => void; onReview?: (charger: string, stars: number, text?: string) => Promise<boolean> }) {
  const [busy, setBusy] = React.useState(false);
  // the whole place's reviews when they are there (the card's charger may have none of its own), else the charger's numbers
  const rating = list.length ? { avg: Math.round((list.reduce((a, r) => a + r.stars, 0) / list.length) * 10) / 10, count: list.length } : c.rating;
  const [writing, setWriting] = React.useState("");
  const [stars, setStars] = React.useState(mine?.stars ?? 0);
  const [open, setOpen] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const save = async () => {
    // with a charge here the review goes with it; otherwise it is a review of the place
    if (mine && onRate) {
      onRate(mine.id, stars, writing.trim() || undefined);
      return setSent(true);
    }
    setBusy(true);
    const done = await onReview?.(c.id, stars, writing.trim() || undefined);
    setBusy(false);
    if (done) setSent(true);
  };
  // like a store's ratings: the number big on the left, the stars and how many on the right; the reviews; then tap to rate, write a review and support
  return (
    <View style={{ gap: space.m }}>
      {rating ? (
        <View accessible accessibilityLabel={`${rating.avg} out of 5, ${rating.count} ${rating.count === 1 ? "rating" : "ratings"}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T s="hero" maxFontSizeMultiplier={1} style={{ fontSize: 56, lineHeight: 62 }}>
            {rating.avg.toFixed(1)}
          </T>
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} size={20} strokeWidth={1.5} color={color.amber} fill={n <= Math.round(rating.avg) ? color.amber : "transparent"} />
              ))}
            </View>
            <T s="subhead" c={color.text2}>
              {rating.count} {rating.count === 1 ? "Rating" : "Ratings"}
            </T>
          </View>
        </View>
      ) : null}
      {list.map((r, i) => (
        <View key={i} accessible style={{ padding: space.m, gap: 4, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.well }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
            <T s="footnote" style={{ fontFamily: "Poppins_600SemiBold" }}>
              {r.name}
            </T>
            <View style={{ flex: 1 }}>
              <Stars n={r.stars} />
            </View>
            <T s="caption" c={color.text3}>
              {ago(r.days)}
            </T>
          </View>
          {r.text ? (
            <T s="footnote" c={color.text2}>
              {r.text}
            </T>
          ) : null}
          {r.reply ? (
            <T s="footnote" c={color.text2} style={{ marginTop: 4, paddingLeft: space.m, borderLeftWidth: 2, borderLeftColor: color.line }}>
              The site: {r.reply}
            </T>
          ) : null}
        </View>
      ))}
      <View ref={box} collapsable={false} style={{ gap: space.m, marginTop: space.m }}>
        <T s="headline" center c={sent ? color.greenText : color.text}>
          {sent ? "Thank you for your review" : "Tap to Rate"}
        </T>
        <View accessibilityLabel="Your stars" style={{ flexDirection: "row", justifyContent: "center", gap: space.l }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Press
              key={n}
              label={`${n} ${n === 1 ? "star" : "stars"}`}
              disabled={sent}
              onPress={() => {
                setStars(n);
                setOpen(true);
              }}
            >
              <Star size={32} strokeWidth={1.5} color={n <= stars ? color.amber : color.text3} fill={n <= stars ? color.amber : "transparent"} />
            </Press>
          ))}
        </View>
        {open && !sent ? (
          <>
            <TextInput
              autoFocus={!stars}
              onFocus={() => setTimeout(() => onWrite?.(), 350)}
              value={writing}
              onChangeText={setWriting}
              placeholder="How was charging here?"
              placeholderTextColor={color.text3}
              multiline
              maxLength={500}
              style={{ minHeight: 88, padding: space.m, borderRadius: radius.inner, backgroundColor: color.fill, color: color.text, fontFamily: "Poppins_400Regular", fontSize: 15, textAlignVertical: "top" }}
            />
            <Button title={busy ? "Saving" : stars ? "Save review" : "Pick the stars first"} disabled={!stars || busy || (!mine && !onReview)} onPress={save} />
          </>
        ) : null}
        <View style={{ flexDirection: "row", gap: space.m }}>
          {open && !sent ? null : <Choice icon={SquarePen} title="Write a Review" disabled={sent} onPress={() => setOpen(true)} />}
          <Choice icon={LifeBuoy} title="Support" onPress={() => router.push("/help")} />
        </View>
      </View>
    </View>
  );
}

/** One of the two choices under the ratings, side by side */
function Choice({ icon: Icon, title, onPress, disabled }: { icon: LucideIcon; title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Press label={title} onPress={onPress} disabled={disabled} style={{ flex: 1 }}>
      <View style={{ height: 52, borderRadius: radius.inner, borderCurve: "continuous", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, backgroundColor: color.well, opacity: disabled ? 0.5 : 1 }}>
        <Icon size={18} strokeWidth={1.75} color={color.greenText} />
        <T s="subhead" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
          {title}
        </T>
      </View>
    </Press>
  );
}

/** The way there, at the bottom: the arrow and the km, like the small card; pressed, Google Maps drives there. */
function Drive({ km, onPress, inCard }: { km: number; onPress: () => void; inCard?: boolean }) {
  const far = kmText(km);
  if (!far) return <Circle icon={Navigation} label="Directions in Google Maps" onPress={onPress} inCard={inCard} at={52} />;
  return (
    <Press label={`Directions in Google Maps, ${far}`} onPress={onPress}>
      <View style={{ height: 52, paddingHorizontal: space.m, borderRadius: 26, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: color.fill, borderWidth: 0.5, borderColor: color.line }}>
        <Navigation size={18} strokeWidth={2} color={color.text} />
        <T s="subhead" numberOfLines={1} style={{ fontFamily: "Poppins_600SemiBold" }}>
          {far}
        </T>
      </View>
    </Press>
  );
}
