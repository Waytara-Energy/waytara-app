import * as React from "react";
import { ScrollView, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";
import { Accessibility, Banknote, Blocks, CalendarPlus, Cctv, Clock3, Coffee, GlassWater, Heart, Info, MapPin, Navigation, ShieldCheck, ShoppingBag, Sofa, SquareParking, Star, Tag, Toilet, Utensils, Wifi, Wind, type LucideIcon } from "lucide-react-native";
import { hoursText, kmText, placeText, stateText, type Charger, type Facility, type Review } from "@/data/chargers";
import type { Charge } from "@/data/store";
import { Circle, Press } from "@/ui/buttons";
import { Fold } from "@/ui/fold";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { ChargeButton, Price } from "./chargers";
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
export function DetailCard({ c, place, onPick, km, fav, onFav, onClose, onCharge, onBook, told, onTell, charging, onDirections, charges, tall, onTall }: Props) {
  const bookable = c.state !== "off" && c.bookable !== false;
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={drag(tall, onTall, onClose)}>
        <View style={{ paddingTop: space.s, paddingHorizontal: pad, paddingBottom: space.m }}>
          <Press label={tall ? "Make the card half as high" : "Open the card over the whole screen"} onPress={() => onTall(!tall)} buzz={false} style={{ alignSelf: "center", paddingVertical: space.xs, paddingHorizontal: space.xl }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.32)" }} />
          </Press>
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
      </GestureDetector>
      <Sheet c={c} place={place} onPick={onPick} charges={charges} tall={tall} onDown={onClose} onUp={() => onTall(true)} />
      <View style={{ flexDirection: "row", gap: space.m, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, borderTopWidth: 0.5, borderTopColor: color.line }}>
        <ChargeButton c={c} kind told={told} charging={charging} onTell={onTell} onCharge={onCharge} />
        <Circle icon={Navigation} label="Directions" onPress={onDirections} inCard at={52} />
      </View>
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
const Sheet = React.memo(function Sheet({ c, place, onPick, charges, tall, onDown, onUp }: { c: Charger; place: Charger[]; onPick: (x: Charger) => void; charges: Charge[]; tall: boolean; onDown: () => void; onUp: () => void }) {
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
  const today = new Date().getDay();
  const own = charges.filter((x) => x.c.id === c.id && x.stars).map((x): Review => ({ name: "You", stars: x.stars!, days: Math.floor((Date.now() - x.end) / 86_400_000), text: x.review ?? "" }));
  // the server's list has the own one in it, too
  const reviews = [...own, ...(c.reviews ?? []).filter((r) => !own.some((o) => o.text && o.text === r.text && o.stars === r.stars))];
  const notes = [c.back, c.update].filter(Boolean);
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pull, native)}>
    <ScrollView indicatorStyle="white" scrollEventThrottle={16} onScroll={(e) => (top.value = e.nativeEvent.contentOffset.y <= 2)} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.l, paddingBottom: space.l }}>
      <Photos c={c} />
      <View style={{ paddingHorizontal: space.s }}>
        <View style={{ height: space.l }} />
        <Price c={c} />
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
            <Heading>Available connectors</Heading>
            <View style={{ gap: space.s }}>
              {place.map((x) => {
                const on = x.id === c.id;
                const ink = x.state === "free" ? color.greenText : x.state === "busy" ? color.amber : color.text3;
                return (
                  <Press key={x.id} label={`${x.label}, ${[x.current, x.kw && `${x.kw} kilowatts`, x.plug].filter(Boolean).join(", ")}, ${stateText(x)}`} selected={on} onPress={() => onPick(x)}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.m, paddingVertical: 10, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: on ? "rgba(74,222,128,0.10)" : "rgba(255,255,255,0.06)", borderWidth: on ? 1 : 0, borderColor: color.green }}>
                      <KindIcon kind={kindOf(x)} at={26} ink={ink} />
                      <View style={{ flex: 1 }}>
                        <T s="subhead" numberOfLines={1} style={{ fontFamily: "Poppins_600SemiBold" }}>
                          {[x.current, x.kw && `${x.kw} kW`].filter(Boolean).join(" · ")}
                        </T>
                        <T s="caption" c={color.text2} numberOfLines={1}>
                          {[x.plug, x.connectors > 1 ? `${x.connectors} connectors` : "", x.mount === "Wall mount" ? "Wall-mounted" : x.mount === "Stand" ? "Standing" : ""].filter(Boolean).join(" · ")}
                        </T>
                      </View>
                      <T s="footnote" c={ink} numberOfLines={1} style={{ fontFamily: "Poppins_500Medium" }}>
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
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.m, marginTop: space.xl }}>
              {c.facilities.map((f) => {
                const [Glyph, name] = FACILITY[f];
                return (
                  <View key={f} accessible accessibilityLabel={name} style={{ alignItems: "center", gap: 6, width: 64 }}>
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

        <View style={{ marginTop: space.l }}>
          <Fold icon={Clock3} title="Timings" value={`Today, ${hoursText(c, today).replace(/^O/, "o")}`} line>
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
          </Fold>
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
