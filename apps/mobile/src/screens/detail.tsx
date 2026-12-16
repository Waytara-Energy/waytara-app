import { ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Svg, { Circle as Dot, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { ArrowLeft, ArrowRight, CalendarPlus, Car, Clock3, Coffee, Heart, Lock, MapPin, Navigation, ShoppingCart, Toilet, UserRound, Utensils, Wifi, type LucideIcon } from "lucide-react-native";
import { Button, Circle } from "@/ui/buttons";
import { T } from "@/ui/text";
import { color, margin, pad, radius, space } from "@/ui/tokens";
import { kmText, type Charger, type Facility } from "@/data/chargers";
import { ChargeButton, Extras, Price, State } from "./chargers";

const FACILITY: Record<Facility, [LucideIcon, string]> = {
  restroom: [Toilet, "Restroom"],
  cafe: [Coffee, "Café"],
  shop: [ShoppingCart, "Shop"],
  food: [Utensils, "Food"],
  wifi: [Wifi, "Wi-Fi"],
  parking: [Car, "Parking"],
};

interface Props {
  c: Charger;
  top: number;
  bottom: number;
  fav: boolean;
  onFav: () => void;
  onBack: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onCharge: () => void;
  onBook: () => void;
  told: boolean;
  onTell: () => void;
  /** a charge of this driver is running somewhere */
  charging: boolean;
  onDirections: () => void;
  onProfile: () => void;
}

/** One charger in full. Nothing scrolls under this card, so it is a plain surface and not glass. */
export function Detail({ c, top, bottom, fav, onFav, onBack, onPrev, onNext, onCharge, onBook, told, onTell, charging, onDirections, onProfile }: Props) {
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: top, paddingHorizontal: margin, paddingBottom: bottom }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back" onPress={onBack} inCard />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {c.private ? <Lock size={15} color={color.text2} /> : null}
            <T s="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
              {c.site}
            </T>
          </View>
          <T s="footnote" c={color.text2} numberOfLines={1}>
            {c.label}, {c.area}
          </T>
        </View>
        <Circle icon={Heart} label={fav ? "Remove from favourites" : "Add to favourites"} on={fav} tint={fav ? "#FB7185" : undefined} onPress={onFav} inCard />
        <Circle icon={UserRound} label="Your profile" onPress={onProfile} inCard />
      </View>

      <View style={{ flex: 1, marginVertical: space.l, borderRadius: radius.card, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
        <ScrollView key={c.id} indicatorStyle="white" contentContainerStyle={{ padding: space.l, paddingBottom: pad }}>
          <Animated.View entering={FadeIn.duration(260)}>
            <Scene />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: space.s, marginTop: space.m }}>
              <State c={c} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
                <T s="footnote" c={color.text2}>
                  {kmText(c.km)} away
                </T>
                <Circle icon={Navigation} label="Directions" onPress={onDirections} inCard at={44} />
              </View>
            </View>
            <View style={{ height: space.l }} />
            <Price c={c} />
            <View style={{ height: space.s }} />
            <Extras c={c} />
            {c.state === "off" ? null : <Button title="Book a time" icon={CalendarPlus} quiet onPress={onBook} style={{ marginTop: space.l }} />}
            <View style={{ flexDirection: "row", justifyContent: "center", gap: space.l, marginTop: pad }}>
              {c.facilities.map((f) => {
                const [Icon, name] = FACILITY[f];
                return (
                  <View key={f} accessible accessibilityLabel={name} style={{ alignItems: "center", gap: 6, minWidth: 56 }}>
                    <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: color.fill }}>
                      <Icon size={20} strokeWidth={1.75} color={color.text} />
                    </View>
                    <T s="caption" c={color.text2}>
                      {name}
                    </T>
                  </View>
                );
              })}
            </View>
            <View style={{ gap: space.m, marginTop: pad, padding: space.l, borderRadius: pad, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.05)" }}>
              <Line icon={Clock3} text={c.hours} />
              {c.note ? <Line icon={MapPin} text={c.note} /> : null}
            </View>
          </Animated.View>
        </ScrollView>
      </View>

      <View style={{ flexDirection: "row", gap: space.m }}>
        {onPrev ? <Circle icon={ArrowLeft} label="Previous charger" onPress={onPrev} inCard at={52} /> : null}
        <ChargeButton c={c} told={told} charging={charging} onTell={onTell} onCharge={onCharge} />
        {onNext ? <Circle icon={ArrowRight} label="Next charger" onPress={onNext} inCard at={52} /> : null}
      </View>
    </View>
  );
}

const Line = ({ icon: Icon, text }: { icon: LucideIcon; text: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
    <Icon size={18} strokeWidth={1.75} color={color.text3} />
    <T s="subhead" style={{ flex: 1 }}>
      {text}
    </T>
  </View>
);

/** Stands in until the site has a photo: a charging bay at dusk. */
function Scene() {
  return (
    <View accessible accessibilityLabel="No photo of this station yet" style={{ height: 176, borderRadius: radius.card - space.l, borderCurve: "continuous", overflow: "hidden" }}>
      <Svg width="100%" height="100%" viewBox="0 0 340 176" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#101C2B" />
            <Stop offset="0.6" stopColor="#2A4148" />
            <Stop offset="1" stopColor="#6B6A52" />
          </LinearGradient>
        </Defs>
        <Rect width="340" height="176" fill="url(#sky)" />
        <Path d="M0 112c30-18 52-8 78-20s50 6 84-4 60 8 90-4 60 6 88-2v60H0Z" fill="#12201A" />
        <Rect y="138" width="340" height="38" fill="#18211D" />
        <Path d="M34 46h272l10 12H24Z" fill="#0C1210" />
        <Rect x="40" y="58" width="260" height="3" fill="#4ADE80" />
        <Rect x="52" y="61" width="6" height="82" fill="#0C1210" />
        <Rect x="282" y="61" width="6" height="82" fill="#0C1210" />
        <Rect x="156" y="82" width="28" height="62" rx="6" fill="#E9EFEB" />
        <Rect x="161" y="88" width="18" height="14" rx="3" fill="#0B8C4C" />
        <Path d="M156 112c-16 0-12 20-26 18M184 112c16 0 12 20 26 18" stroke="#0C1210" strokeWidth="3" fill="none" />
        {[66, 206].map((x) => (
          <Path key={x} d={`M${x} 142v-12c0-5 4-7 10-8l8-12c2-3 5-4 9-4h14c4 0 7 1 9 4l7 12c5 1 8 3 8 8v12Z`} fill="#F4F7F5" />
        ))}
        {[80, 116, 220, 256].map((x) => (
          <Dot key={x} cx={x} cy={143} r={7} fill="#0C1210" stroke="#9AA6A0" strokeWidth={2} />
        ))}
      </Svg>
    </View>
  );
}
