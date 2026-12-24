import * as React from "react";
import { Linking, Platform, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import { WifiOff } from "lucide-react-native";
import { Button } from "./buttons";
import { haptic } from "./haptics";
import { Badge } from "./parts";
import { T } from "./text";
import { color, edge, pad, radius, space, widest } from "./tokens";

/** No internet: a card at the bottom of every screen, like "Booking cancelled", until the phone is back online. */
export function OfflineCard() {
  const net = useNetworkState();
  const inset = useSafeAreaInsets();
  // the phone says so itself: no network, or a network that does not reach the internet
  const off = net.isConnected === false || net.isInternetReachable === false;
  const [hidden, setHidden] = React.useState(false);
  React.useEffect(() => {
    if (off) haptic.bad();
    else setHidden(false);
  }, [off]);
  if (!off || hidden) return null;
  const settings = () => {
    if (Platform.OS === "android") void Linking.sendIntent("android.settings.WIRELESS_SETTINGS").catch(() => Linking.openSettings());
    else void Linking.openSettings();
  };
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOutDown.duration(200)} pointerEvents="box-none" style={{ position: "absolute", left: edge, right: edge, bottom: inset.bottom + edge, alignItems: "center", zIndex: 50 }}>
      <View accessibilityLiveRegion="assertive" style={{ width: "100%", maxWidth: widest.card, padding: pad, paddingBottom: space.l, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line, boxShadow: "0px 10px 30px rgba(0,0,0,0.35)" }}>
        <Badge icon={WifiOff} at={56} ink={color.amber} />
        <T s="title2" style={{ marginTop: space.l }}>
          No internet connection
        </T>
        <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
          Check your mobile data or Wi-Fi. The app carries on by itself as soon as you are back online. A charge that is running goes on.
        </T>
        <View style={{ flexDirection: "row", gap: space.m, marginTop: space.xl, marginHorizontal: space.l - pad }}>
          <Button title="Close" quiet onPress={() => setHidden(true)} style={{ flex: 1 }} />
          <Button title="Open settings" onPress={settings} style={{ flex: 1 }} />
        </View>
      </View>
    </Animated.View>
  );
}
