import * as React from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { Accessibility, Banknote, Blocks, CalendarPlus, Cctv, Coffee, GlassWater, Heart, Info, MapPin, Navigation, ShieldCheck, ShoppingBag, Sofa, SquareParking, Star, Tag, Toilet, Utensils, Wifi, Wind, type LucideIcon } from "lucide-react-native";
import { hoursText, kmText, placeText, stateText, type Charger, type Facility, type Review } from "@/data/chargers";
import type { Charge } from "@/data/store";
import { Circle, Press } from "@/ui/buttons";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { ChargeButton, Price } from "./chargers";
import { isPlug, PlugIcon } from "@/ui/plug-face";
import { KindIcon, kindOf } from "@/ui/charger-kind";
import { Photos } from "./photos";

const FACILITY: Record<Facility, [LucideIcon, string]> = { restroom: [Toilet, "Restroom"], cafe: [Coffee, "Cafe"], shop: [ShoppingBag, "Shop"], food: [Utensils, "Food"], wifi: [Wifi, "Wi-Fi"], parking: [SquareParking, "Parking"], drinking_water: [GlassWater, "Water"], rest_area: [Sofa, "Rest area"], air: [Wind, "Air"], cctv: [Cctv, "CCTV"], security: [ShieldCheck, "Security"], wheelchair: [Accessibility, "Wheelchair"], play_area: [Blocks, "Play area"], atm: [Banknote, "ATM"] };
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
  /** open over the whole screen; otherwise over half of it, with the map above, like Apple Maps */
  tall: boolean;
  onTall: (tall: boolean) => void;
  /** over the whole screen with no card around it: black, the buttons float over a fade at the bottom; how much the phone's own bar takes */
  bare?: number;
  /** in the page: how high the photos are, so the first row of connectors ends just over the buttons */
  photos?: number;
  /** minutes by car, when known */
  mins?: number;
  /** the page is scrolled away from its top (the header then fades the page under it) */
  onScrolled?: (away: boolean) => void;
  /** a swipe to the side on the page: the next place (1) or the one before (-1) */
  onSwipe?: (by: 1 | -1) => void;
  /** the way the last swipe went, so the next place slides in from that side */
  went?: 1 | -1;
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
export function DetailCard({ bare, photos, mins, onScrolled, onSwipe, went = 1, c, place, onPick, km, fav, onFav, onClose, onCharge, onBook, told, onTell, charging, onDirections, charges, tall, onTall }: Props) {
  const bookable = c.state !== "off" && c.bookable !== false;
  // a new place slides in from the side the page was swiped, like turning a page
  const { width } = useWindowDimensions();
  const dx = useSharedValue(0);
  const fade = useSharedValue(1);
  const where = c.siteId ?? c.site;
  const was = React.useRef(where);
  React.useEffect(() => {
    if (was.current === where) return;
    was.current = where;
    dx.value = went * width * 0.35;
    fade.value = 0.2;
    dx.value = withSpring(0, { damping: 26, stiffness: 260, mass: 0.8 });
    fade.value = withTiming(1, { duration: 220 });
  }, [where, went, width, dx, fade]);
  const slide = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateX: dx.value }] }));
  return (
    <View style={{ flex: 1 }}>
      {bare === undefined ? <GestureDetector gesture={drag(tall, onTall, onClose)}>
        <View style={{ paddingTop: space.s, paddingHorizontal: pad, paddingBottom: space.m }}>
          {bare === undefined ? (
            <Press label="Open the charger over the whole screen" onPress={() => onTall(true)} buzz={false} style={{ alignSelf: "center", paddingVertical: space.xs, paddingHorizontal: space.xl }}>
              <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.32)" }} />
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
      <Animated.View style={[{ flex: 1 }, slide]}>
      <Sheet c={c} onSwipe={onSwipe} onScrolled={onScrolled} photos={photos} mins={mins} km={km} place={place} onPick={onPick} charges={charges} tall={tall} onDown={onClose} onUp={() => onTall(true)} room={bare === undefined ? space.l : 120 + bare} />
      </Animated.View>
      {bare === undefined ? (
        <View style={{ flexDirection: "row", gap: space.m, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, borderTopWidth: 0.5, borderTopColor: color.line }}>
          <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} />
          <Circle icon={Navigation} label="Directions" onPress={onDirections} inCard at={52} />
        </View>
      ) : (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <LinearGradient pointerEvents="none" colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.85)", "#000000"]} locations={[0, 0.45, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: pad, paddingTop: space.xxl, paddingBottom: bare + space.m }}>
            <Circle icon={Heart} label={fav ? "Remove from favourites" : "Add to favourites"} on={fav} tint={fav ? "#FB7185" : undefined} onPress={onFav} at={52} />
            <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} />
            {bookable ? <Circle icon={CalendarPlus} label="Book a time" onPress={onBook} at={52} /> : null}
          </View>
        </View>
      )}
    </View>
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
const Sheet = React.memo(function Sheet({ c, onSwipe, onScrolled, photos, mins, km, place, onPick, charges, tall, onDown, onUp, room }: { c: Charger; onSwipe?: (by: 1 | -1) => void; onScrolled?: (away: boolean) => void; photos?: number; mins?: number; km: number; place: Charger[]; onPick: (x: Charger) => void; charges: Charge[]; tall: boolean; onDown: () => void; onUp: () => void; /** empty space at the end, so nothing stays under the buttons */ room: number }) {
  // a pull down anywhere in the card makes it smaller, when what is in it is scrolled to the top; a push up while it is half high makes it tall
  const top = useSharedValue(true);
  const began = useSharedValue(true);
  const native = Gesture.Native();
  // left and right under the photos: the next or the last place (the photos keep their own swipe)
  const side = Gesture.Pan()
    .enabled(!!onSwipe)
    .activeOffsetX([-28, 28])
    .failOffsetY([-14, 14])
    .simultaneousWithExternalGesture(native)
    .onEnd((e) => {
      if (!onSwipe) return;
      if (e.translationX < -60 || e.velocityX < -700) runOnJS(onSwipe)(1);
      else if (e.translationX > 60 || e.velocityX > 700) runOnJS(onSwipe)(-1);
    });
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
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pull, native)}>
    <ScrollView indicatorStyle="white" scrollEventThrottle={16} onScroll={(e) => {
      const at = e.nativeEvent.contentOffset.y <= 2;
      if (at !== top.value) onScrolled?.(!at);
      top.value = at;
    }} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.l, paddingBottom: room }}>
      {photos ? <View style={{ height: space.m }} /> : null}
      <Photos c={c} tall={photos} />
      <GestureDetector gesture={side}>
      <View collapsable={false} style={{ paddingHorizontal: space.s }}>
        <View style={{ height: space.l }} />
        {photos ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
            <View style={{ flex: 1 }}>
              <Price c={c} left />
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              {c.rating ? (
                <View accessible accessibilityLabel={`Rated ${c.rating.avg.toFixed(1)} out of 5, ${c.rating.count} ${c.rating.count === 1 ? "review" : "reviews"}`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Star size={15} color={color.amber} fill={color.amber} />
                  <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
                    {c.rating.avg.toFixed(1)}
                  </T>
                  <T s="footnote" c={color.text2}>
                    ({c.rating.count})
                  </T>
                </View>
              ) : null}
              {mins || kmText(km) ? (
                <T s="footnote" c={color.text2} numberOfLines={1}>
                  {[mins ? (mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`) : "", kmText(km)].filter(Boolean).join(" · ")}
                </T>
              ) : null}
            </View>
          </View>
        ) : (
          <Price c={c} />
        )}
        {c.allowance ? (
          <T s="footnote" c={color.text2} center>
            {c.allowance}
          </T>
        ) : null}
        {notes.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, marginTop: space.m, paddingHorizontal: space.m, paddingVertical: 10, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(251,191,36,0.12)" }}>
            <Info size={16} color={color.amber} />
            <T s="footnote" style={{ flex: 1 }}>
              {notes.join(". ")}
            </T>
          </View>
        ) : null}

        {place.length ? (
          <>
            <View accessibilityLabel="Connectors here" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s, marginTop: space.l }}>
              {place.map((x) => {
                const on = x.id === c.id;
                const ink = x.state === "free" ? color.greenText : x.state === "busy" ? color.amber : color.text3;
                return (
                  <Press key={x.id} label={`${x.label}, ${[x.plug, x.current, x.kw && `${x.kw} kilowatts`].filter(Boolean).join(", ")}, ${stateText(x)}`} selected={on} onPress={() => onPick(x)}>
                    <View style={{ alignItems: "center", gap: space.xs, paddingVertical: space.m, paddingHorizontal: space.s, minWidth: 104, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: on ? "rgba(74,222,128,0.10)" : "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: on ? color.green : "transparent" }}>
                      {x.plug && isPlug(x.plug) ? <PlugIcon plug={x.plug} at={44} /> : <KindIcon kind={kindOf(x)} at={44} ink={color.text} />}
                      <T s="footnote" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                        {x.plug || x.current}
                      </T>
                      <T s="caption" c={color.text2} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                        {[x.current, x.kw && `${x.kw} kW`].filter(Boolean).join(" · ")}
                      </T>
                      <T s="caption" c={ink} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_500Medium" }}>
                        {stateText(x)}
                      </T>
                    </View>
                  </Press>
                );
              })}
            </View>
          </>
        ) : null}

        {c.facilities.length ? (
          <>
            <View style={{ flexDirection: "row", justifyContent: "center", marginTop: space.xl }}>
              {c.facilities.slice(0, 5).map((f) => {
                const [Glyph, name] = FACILITY[f];
                return (
                  <View key={f} accessible accessibilityLabel={name} style={{ alignItems: "center", gap: 6, flex: 1, maxWidth: 76 }}>
                    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
                      <Glyph size={19} strokeWidth={1.75} color={color.text} />
                    </View>
                    <T s="caption" c={color.text2} numberOfLines={1}>
                      {name}
                    </T>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {c.offers?.length ? (
          <>
            <Heading>Offers</Heading>
            <View style={{ gap: space.s }}>
              {c.offers.map((o) => (
                <View key={o.title} style={{ flexDirection: "row", gap: space.m, padding: space.m, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(74,222,128,0.10)" }}>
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
                <View key={i} accessible style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 36, alignItems: "center", paddingHorizontal: space.m, borderRadius: 12, borderCurve: "continuous", backgroundColor: on ? "rgba(74,222,128,0.14)" : "transparent" }}>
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

        <Heading>{c.rating ? `Reviews · ${c.rating.avg.toFixed(1)}` : "Reviews"}</Heading>
        <Reviews c={c} list={reviews} />

        {c.note ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 52, marginTop: space.l, borderTopWidth: 0.5, borderTopColor: "rgba(255,255,255,0.24)" }}>
            <MapPin size={18} strokeWidth={1.75} color={color.text2} />
            <T s="subhead" style={{ flex: 1 }}>
              {c.note}
            </T>
          </View>
        ) : null}
      </View>
      </GestureDetector>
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
function Reviews({ c, list }: { c: Charger; list: Review[] }) {
  return (
    <View style={{ gap: space.m }}>
      {c.rating ? (
        <View accessible accessibilityLabel={`${c.rating.avg} out of 5, ${c.rating.count} ratings`} style={{ flexDirection: "row", alignItems: "center", gap: space.l }}>
          <View style={{ alignItems: "center" }}>
            <T s="hero" maxFontSizeMultiplier={1} style={{ fontSize: 48, lineHeight: 54 }}>
              {c.rating.avg.toFixed(1)}
            </T>
            <T s="caption" c={color.text2}>
              out of 5
            </T>
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            {(c.rating.stars ?? []).map((n, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
                <T s="caption" c={color.text3} maxFontSizeMultiplier={1} style={{ width: 8, fontSize: 10, lineHeight: 12 }}>
                  {5 - i}
                </T>
                <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: color.fill }}>
                  <View style={{ width: `${(n / c.rating!.count) * 100}%`, height: 4, borderRadius: 2, backgroundColor: color.text2 }} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {list.map((r, i) => (
        <View key={i} accessible style={{ padding: space.m, gap: 4, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)" }}>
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
      {list.length || c.rating ? null : (
        <T s="footnote" c={color.text2}>
          No reviews yet.
        </T>
      )}
    </View>
  );
}
