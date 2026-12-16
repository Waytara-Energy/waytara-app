import * as React from "react";
import { FlatList, ScrollView, View } from "react-native";
import { Check, Search } from "lucide-react-native";
import { Button, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { BRANDS, findVehicles, type Vehicle } from "@/data/vehicles";

const keyOf = (v: Vehicle) => `${v.brand} ${v.model}`;

export function VehicleStep({ picked, onPick, onNext }: { picked: Vehicle | null; onPick: (v: Vehicle | null) => void; onNext: () => void }) {
  const [q, setQ] = React.useState("");
  const [brand, setBrand] = React.useState<string | null>(null);
  const list = React.useMemo(() => findVehicles(q, brand), [q, brand]);
  return (
    <View style={{ flex: 1, paddingTop: pad }}>
      <View style={{ paddingHorizontal: pad }}>
        <T s="title2">Select your vehicle</T>
        <T s="subhead" c={color.text2} style={{ marginTop: space.xs, marginBottom: space.l }}>
          We show the chargers that fit it.
        </T>
        <Field label="Search" icon={Search} pill placeholder="Brand or model" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0, marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
        {[null, ...BRANDS].map((b) => {
          const on = b === brand;
          return (
            <Press
              key={b ?? "all"}
              label={b ?? "All brands"}
              selected={on}
              buzz={false}
              onPress={() => {
                haptic.pick();
                setBrand(b);
              }}
            >
              <View style={{ height: size.tap, paddingHorizontal: space.l, borderRadius: size.tap / 2, justifyContent: "center", backgroundColor: on ? color.text : color.fill }}>
                <T s="subhead" c={on ? "#000000" : color.text} style={{ fontFamily: "Poppins_500Medium" }}>
                  {b ?? "All"}
                </T>
              </View>
            </Press>
          );
        })}
      </ScrollView>
      <FlatList
        data={list}
        keyExtractor={keyOf}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        indicatorStyle="white"
        style={{ flex: 1, marginTop: space.m }}
        contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: space.l }}
        ListEmptyComponent={
          <T s="subhead" c={color.text2} center style={{ paddingVertical: space.xxl }}>
            No vehicle matches. Check the spelling, or continue without it.
          </T>
        }
        renderItem={({ item }) => {
          const on = !!picked && keyOf(picked) === keyOf(item);
          return (
            <Press
              label={keyOf(item)}
              selected={on}
              buzz={false}
              onPress={() => {
                haptic.pick();
                onPick(on ? null : item);
              }}
            >
              <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.m, marginHorizontal: -space.m, paddingHorizontal: space.m, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: on ? color.fill : "transparent" }}>
                <View style={{ flex: 1 }}>
                  <T s="headline">{item.model}</T>
                  <T s="footnote" c={color.text2}>
                    {item.brand}
                  </T>
                </View>
                <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? color.green : "transparent", borderWidth: on ? 0 : 1.5, borderColor: color.line }}>{on ? <Check size={16} strokeWidth={3} color={color.text} /> : null}</View>
              </View>
            </Press>
          );
        }}
      />
      <View style={{ paddingHorizontal: pad, paddingTop: space.m, paddingBottom: space.s, borderTopWidth: 1, borderTopColor: color.line }}>
        <Button title={picked ? `Continue with ${picked.model}` : "Continue"} disabled={!picked} onPress={onNext} />
        <Link
          title="My vehicle is not listed"
          onPress={() => {
            onPick(null);
            onNext();
          }}
        />
      </View>
    </View>
  );
}
