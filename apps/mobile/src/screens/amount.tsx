import * as React from "react";
import { useWindowDimensions, View } from "react-native";
import { Delete, PlugZap, Wallet, X, Zap } from "lucide-react-native";
import { Button, Circle, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { kwhFor, rupees, typeKey, type Charger } from "@/data/chargers";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

export function AmountStep({ c, onClose, onStart, onWallet }: { c: Charger; onClose: () => void; onStart: () => void; onWallet: () => void }) {
  const [text, setText] = React.useState("500");
  const [fresh, setFresh] = React.useState(true);
  const [plugged, setPlugged] = React.useState(false);
  // a short phone gets smaller keys and gaps, never below the 44 pt a finger needs
  const short = useWindowDimensions().height < 740;
  const gap = short ? space.m : space.xl;
  const amount = Number(text) || 0;
  const kwh = kwhFor(amount, c.price);

  // for the design: the car is "plugged in" after a few seconds; the real app hears it from the charger
  React.useEffect(() => {
    const t = setTimeout(() => {
      setPlugged(true);
      haptic.good();
    }, 6000);
    return () => clearTimeout(t);
  }, []);

  const press = (k: string) => {
    haptic.pick();
    // the suggested amount is replaced by the first digit typed
    setText(fresh && k !== "del" ? typeKey("", k) : fresh ? "" : typeKey(text, k));
    setFresh(false);
  };

  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <View style={{ flex: 1 }}>
          <T s="title3" numberOfLines={1}>
            {c.site}
          </T>
          <T s="footnote" c={color.text2} numberOfLines={1}>
            {c.label}, {c.area}
          </T>
        </View>
        <Circle icon={Wallet} label="Wallet" onPress={onWallet} inCard />
      </View>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${amount} rupees, about ${kwh} kilowatt hours`} style={{ marginVertical: gap }}>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit c={text ? color.text : color.text3}>
          ₹{text || "0"}
        </T>
        <T s="subhead" center c={color.text2}>
          ≈ {kwh} kWh at {rupees(c.price)}/kWh
        </T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: short ? space.s : space.m }}>
        {KEYS.map((k) => (
          <Press key={k} label={k === "del" ? "Delete" : k === "." ? "Decimal point" : k} buzz={false} onPress={() => press(k)} style={{ width: "30.5%" }}>
            <View style={{ height: short ? 46 : 52, borderRadius: radius.inner, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: k === "del" ? "transparent" : color.fill }}>
              {k === "del" ? (
                <Delete size={24} strokeWidth={1.75} color={color.text} />
              ) : (
                <T s="title2" maxFontSizeMultiplier={1.2}>
                  {k}
                </T>
              )}
            </View>
          </Press>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: space.m, marginTop: gap, marginHorizontal: space.l - pad }}>
        <Circle icon={X} label="Close" onPress={onClose} inCard at={52} />
        {amount < 10 ? (
          <Button title="At least ₹10" disabled style={{ flex: 1 }} />
        ) : plugged ? (
          <Button title="Start charging" icon={Zap} onPress={onStart} style={{ flex: 1 }} />
        ) : (
          // a state, not a button: the charger tells the app when the car is plugged in
          <View accessible accessibilityLabel="Waiting for your car. Plug it in." style={{ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, borderRadius: 26, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.3)" }}>
            <PlugZap size={20} color={color.text} />
            <T s="headline">Plug in your car</T>
          </View>
        )}
      </View>
    </View>
  );
}
