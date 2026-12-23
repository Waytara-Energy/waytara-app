import { Image, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { ChevronLeft, Lock, Search, UserRound } from "lucide-react-native";
import { Circle } from "./buttons";
import { T } from "./text";
import { color, margin, space } from "./tokens";

/** The brand logo, plain "waytara" (the app is called WayTara). */
export function Logo() {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="WayTara" style={{ flexDirection: "row", alignItems: "center" }}>
      {/* eslint-disable-next-line @typescript-eslint/no-require-imports */}
      <Image source={require("../../assets/logo.png")} tintColor={color.text} resizeMode="contain" style={{ width: 114, height: 24 }} />
    </View>
  );
}

/** The logo on the left, and once signed in: search and profile. */
export function Header({ top, actions, onSearch, onProfile, place, onBack }: { top: number; actions?: boolean; onSearch?: () => void; onProfile?: () => void; /** a charger is open over the whole screen: where it is, in place of the logo */ place?: { title: string; km?: string; sub: string; locked: boolean } | null; /** leaves the charger page */ onBack?: () => void }) {
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top, left: margin, right: margin, height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.m }}>
      {place ? <Circle icon={ChevronLeft} label="Back to the map" onPress={onBack} /> : null}
      {place ? (
        <Animated.View key="place" entering={FadeIn.duration(220)} accessible accessibilityRole="header" accessibilityLabel={`${place.locked ? "Private charger, " : ""}${place.title}${place.km ? `, ${place.km} away` : ""}, ${place.sub}`} style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {place.locked ? <Lock size={16} strokeWidth={2.2} color={color.text} /> : null}
            <T s="title3" numberOfLines={1} style={{ flexShrink: 1 }}>
              {place.title}
            </T>
            {place.km ? (
              <T s="title3" c={color.text2} numberOfLines={1} style={{ fontFamily: "Poppins_400Regular", flexShrink: 0 }}>
                · {place.km}
              </T>
            ) : null}
          </View>
          <T s="caption" c={color.text2} numberOfLines={1}>
            {place.sub}
          </T>
        </Animated.View>
      ) : (
        <Logo />
      )}
      {actions ? (
        <Animated.View entering={FadeIn.duration(300)} style={{ flexDirection: "row", gap: space.m }}>
          <Circle icon={Search} label="Search chargers" onPress={onSearch} />
          {place ? null : <Circle icon={UserRound} label="Your profile" onPress={onProfile} />}
        </Animated.View>
      ) : null}
    </View>
  );
}
