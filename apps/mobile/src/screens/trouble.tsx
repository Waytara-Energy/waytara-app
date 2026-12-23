import { View } from "react-native";
import { LocateOff, MapPinOff, Radar, Search, WifiOff, type LucideIcon } from "lucide-react-native";
import { Button, Link, Press } from "@/ui/buttons";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** When the chargers cannot be shown: what is wrong, and the one thing that helps. */
function Trouble({ icon, title, text, action, onAction, other, onOther }: { icon: LucideIcon; title: string; text: string; action: string; onAction: () => void; other?: string; onOther?: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: other ? space.m : pad }}>
      <Badge icon={icon} at={56} />
      <T s="title2" style={{ marginTop: space.l }}>
        {title}
      </T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs, marginBottom: space.xl }}>
        {text}
      </T>
      <Button title={action} onPress={onAction} />
      {other ? (
        <View style={{ marginTop: space.xs }}>
          <Link title={other} onPress={onOther} />
        </View>
      ) : null}
    </View>
  );
}

export function NoLocation({ onSettings, onSearch }: { onSettings: () => void; onSearch: () => void }) {
  return <Trouble icon={LocateOff} title="Location is off" text="Turn it on in Settings to see the chargers nearest to you, or look for a place yourself." action="Open Settings" onAction={onSettings} other="Search a place" onOther={onSearch} />;
}

export function NoInternet({ onAgain }: { onAgain: () => void }) {
  return <Trouble icon={WifiOff} title="No internet" text="Check your connection. A charge that is running goes on by itself." action="Try again" onAction={onAgain} />;
}

export function NoChargers({ onSearch, onAgain }: { onSearch: () => void; onAgain: () => void }) {
  return <Trouble icon={MapPinOff} title="No chargers near you" text="There is no WayTara charger within 25 km of you yet. Move the map to see the others, or search a place." action="Search a place" onAction={onSearch} other="Look again" onOther={onAgain} />;
}

/** None in the circle around the phone yet: the circle grows by itself, and the map with it, until a charger is in it. */
export function Widening({ km, before, onSearch }: { km: number; before: number | null; onSearch: () => void }) {
  return (
    <View style={{ padding: pad }}>
      <Press label="Search a place" onPress={onSearch}>
        <View style={{ height: 48, borderRadius: 24, borderCurve: "continuous", flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.l, backgroundColor: color.fill, borderWidth: 0.5, borderColor: color.line }}>
          <Search size={20} strokeWidth={2} color={color.text2} />
          <T s="body" c={color.text2}>
            Search a place or a charger
          </T>
        </View>
      </Press>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: space.m, marginTop: space.l }}>
        <Badge icon={Radar} at={48} />
        <View style={{ flex: 1 }}>
          <T s="headline">Looking within {km} km</T>
          <T s="subhead" c={color.text2} style={{ marginTop: 2 }}>
            {before ? `No charger within ${before} km, so the search goes wider.` : "Finding the chargers nearest to you."}
          </T>
        </View>
      </View>
    </View>
  );
}
