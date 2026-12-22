import { Image, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Search, UserRound } from "lucide-react-native";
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
export function Header({ top, actions, onSearch, onProfile }: { top: number; actions?: boolean; onSearch?: () => void; onProfile?: () => void }) {
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top, left: margin, right: margin, height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Logo />
      {actions ? (
        <Animated.View entering={FadeIn.duration(300)} style={{ flexDirection: "row", gap: space.m }}>
          <Circle icon={Search} label="Search chargers" onPress={onSearch} />
          <Circle icon={UserRound} label="Your profile" onPress={onProfile} />
        </Animated.View>
      ) : null}
    </View>
  );
}
