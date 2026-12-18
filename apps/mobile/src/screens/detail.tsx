import * as React from "react";
import { ScrollView, View } from "react-native";
import { Accessibility, ArrowLeft, ArrowRight, Banknote, Blocks, CalendarPlus, Cctv, Clock3, Coffee, GlassWater, Heart, Info, Lock, MapPin, Navigation, ShieldCheck, ShoppingBag, Sofa, SquareParking, Star, Tag, Toilet, UserRound, Utensils, Wifi, Wind, type LucideIcon } from "lucide-react-native";
import { hoursText, kmText, placeText, type Charger, type Facility, type Review } from "@/data/chargers";
import type { Charge } from "@/data/store";
import { Button, Circle } from "@/ui/buttons";
import { Fold } from "@/ui/fold";
import { Pager } from "@/ui/pager";
import { T } from "@/ui/text";
import { color, margin, pad, radius, space, widest } from "@/ui/tokens";
import { ChargeButton, Dial, Price } from "./chargers";
import { Photos } from "./photos";

const FACILITY: Record<Facility, [LucideIcon, string]> = { restroom: [Toilet, "Restroom"], cafe: [Coffee, "Cafe"], shop: [ShoppingBag, "Shop"], food: [Utensils, "Food"], wifi: [Wifi, "Wi-Fi"], parking: [SquareParking, "Parking"], drinking_water: [GlassWater, "Water"], rest_area: [Sofa, "Rest area"], air: [Wind, "Air"], cctv: [Cctv, "CCTV"], security: [ShieldCheck, "Security"], wheelchair: [Accessibility, "Wheelchair"], play_area: [Blocks, "Play area"], atm: [Banknote, "ATM"] };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Props {
  list: Charger[];
  at: number;
  onAt: (i: number) => void;
  km: (c: Charger) => number;
  top: number;
  bottom: number;
  fav: boolean;
  onFav: () => void;
  onBack: () => void;
  onCharge: () => void;
  onBook: () => void;
  told: boolean;
  onTell: () => void;
  charging: boolean;
  onDirections: () => void;
  onProfile: () => void;
  /** the own charges: what was rated here is shown with the reviews */
  charges: Charge[];
}

/**
 * One charger in full. The bar above, the card and the buttons below stay where they are; only what is in the card slides to the next charger. Nothing
 * scrolls under this card, so it is a plain surface and not glass.
 */
export function Detail({ list, at, onAt, km, top, bottom, fav, onFav, onBack, onCharge, onBook, told, onTell, charging, onDirections, onProfile, charges }: Props) {
  const c = list[at];
  const [box, setBox] = React.useState<{ w: number; h: number } | null>(null);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={{ flex: 1, width: "100%", maxWidth: widest.page, alignSelf: "center", paddingTop: top, paddingHorizontal: margin, paddingBottom: bottom }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back to the map" onPress={onBack} inCard />
        <View style={{ flex: 1 }} />
        <Circle icon={Heart} label={fav ? "Remove from favourites" : "Add to favourites"} on={fav} tint={fav ? "#FB7185" : undefined} onPress={onFav} inCard />
        <Circle icon={UserRound} label="Your profile" onPress={onProfile} inCard />
      </View>

      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          // without the edge of the card
          setBox({ w: width - 2, h: height - 2 });
        }}
        style={{ flex: 1, marginVertical: space.l, borderRadius: radius.card, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}
      >
        {box ? (
          <Pager count={list.length} at={at} onAt={onAt} width={box.w} height={box.h}>
            {(i) => <Sheet c={list[i]} km={km(list[i])} charges={charges} />}
          </Pager>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", gap: space.m, marginBottom: space.m }}>
        <Button title="Directions" icon={Navigation} quiet onPress={onDirections} style={{ flex: 1 }} />
        <Button title="Book a time" icon={CalendarPlus} quiet disabled={c.state === "off" || c.bookable === false} onPress={onBook} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Previous charger" disabled={at === 0} onPress={() => onAt(at - 1)} inCard at={52} />
        <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} />
        <Circle icon={ArrowRight} label="Next charger" disabled={at === list.length - 1} onPress={() => onAt(at + 1)} inCard at={52} />
      </View>
      </View>
    </View>
  );
}

const Fact = ({ value, name }: { value: string; name: string }) => (
  <View accessible style={{ flex: 1, alignItems: "center", paddingVertical: space.s, paddingHorizontal: 4, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)" }}>
    <T s="footnote" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
      {value}
    </T>
    <T s="caption" c={color.text2} numberOfLines={1} maxFontSizeMultiplier={1.2}>
      {name}
    </T>
  </View>
);

/** What the card says about one charger: what it is, what it costs, what to know, what is around it; the rest opens on a press. */
const Sheet = React.memo(function Sheet({ c, km, charges }: { c: Charger; km: number; charges: Charge[] }) {
  const today = new Date().getDay();
  const own = charges.filter((x) => x.c.id === c.id && x.stars).map((x): Review => ({ name: "You", stars: x.stars!, days: Math.floor((Date.now() - x.end) / 86_400_000), text: x.review ?? "" }));
  // the server's list has the own one in it, too
  const reviews = [...own, ...(c.reviews ?? []).filter((r) => !own.some((o) => o.text && o.text === r.text && o.stars === r.stars))];
  const facts = [c.kw ? { value: `${c.kw} kW`, name: c.current || "Power" } : null, c.plug ? { value: c.connectors === 1 ? "1 connector" : `${c.connectors} connectors`, name: c.plug } : null, c.mount ? { value: c.mount, name: "Charger" } : null].filter((x) => x !== null);
  const notes = [c.back, c.update].filter(Boolean);
  return (
    <ScrollView indicatorStyle="white" style={{ flex: 1 }} contentContainerStyle={{ padding: space.l, paddingBottom: space.s }}>
      <Photos c={c} />
      <View style={{ paddingHorizontal: space.s }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, marginTop: space.l }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {c.private ? <Lock size={16} color={color.text2} /> : null}
              <T s="title3" numberOfLines={2} accessibilityRole="header" style={{ flexShrink: 1 }}>
                {c.site}
              </T>
            </View>
            <T s="footnote" c={color.text2}>
              {[placeText(c), kmText(km).replace(" ", "\u00a0")].filter(Boolean).join(" · ")}
            </T>
          </View>
          <Dial c={c} at={52} />
        </View>

        <View style={{ flexDirection: "row", gap: space.s, marginTop: space.l }}>
          {facts.map((f) => (
            <Fact key={f.name} {...f} />
          ))}
        </View>

        <View style={{ height: space.m }} />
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

        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-evenly", gap: space.s, marginTop: space.l, marginBottom: space.l }}>
          {c.facilities.map((f) => {
            const [Icon, name] = FACILITY[f];
            return (
              <View key={f} accessible accessibilityLabel={name} style={{ alignItems: "center", gap: 6, minWidth: 56 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
                  <Icon size={19} strokeWidth={1.75} color={color.text} />
                </View>
                <T s="caption" c={color.text2}>
                  {name}
                </T>
              </View>
            );
          })}
        </View>

        <Fold icon={Tag} title="Offers and discounts" value={c.offers ? String(c.offers.length) : "None now"} line>
          {c.offers ? (
            <View style={{ gap: space.m }}>
              {c.offers.map((o) => (
                <View key={o.title} style={{ padding: space.m, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(74,222,128,0.10)" }}>
                  <T s="subhead" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
                    {o.title}
                  </T>
                  <T s="footnote" c={color.text2}>
                    {o.text}
                  </T>
                </View>
              ))}
            </View>
          ) : (
            <T s="footnote" c={color.text2}>
              New offers of this site show up here and are taken off by themselves.
            </T>
          )}
        </Fold>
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
        <Fold icon={Star} title="Ratings and reviews" value={c.rating ? `${c.rating.avg.toFixed(1)} (${c.rating.count})` : reviews.length ? String(reviews.length) : "None yet"} line>
          <Reviews c={c} list={reviews} />
        </Fold>
        {c.note ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 52, borderTopWidth: 0.5, borderTopColor: "rgba(255,255,255,0.24)" }}>
            <MapPin size={18} strokeWidth={1.75} color={color.text2} />
            <T s="subhead" style={{ flex: 1 }}>
              {c.note}
            </T>
          </View>
        ) : null}
      </View>
    </ScrollView>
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

/** The average with how many gave how much, and what drivers wrote. Only who has charged here can rate it, right after the charge. */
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
      <T s="footnote" c={color.text3}>
        {list.length ? "You can rate a charger right after charging there." : "Be the first: you can rate it right after charging here."}
      </T>
    </View>
  );
}
