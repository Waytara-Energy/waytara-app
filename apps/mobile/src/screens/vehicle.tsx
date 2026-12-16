import * as React from "react";
import { FlatList, ScrollView, TextInput, View } from "react-native";
import { Check, Search } from "lucide-react-native";
import { Button, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { BRANDS, carName as keyOf, findVehicles, type Vehicle } from "@/data/vehicles";

/** Choosing a vehicle. It cannot be skipped: one that is not in the list is typed in. */
export function VehicleStep({ title = "Select your vehicle", sub = "You can add more vehicles later in your profile.", action = "Continue with", onNext }: { title?: string; sub?: string; action?: string; onNext: (v: Vehicle) => void }) {
  const [picked, onPick] = React.useState<Vehicle | null>(null);
  const [own, setOwn] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [brand, setBrand] = React.useState<string | null>(null);
  const list = React.useMemo(() => findVehicles(q, brand), [q, brand]);
  if (own) return <OwnVehicle onBack={() => setOwn(false)} onNext={onNext} />;
  return (
    <View style={{ flex: 1, paddingTop: pad }}>
      <View style={{ paddingHorizontal: pad }}>
        <T s="title2">{title}</T>
        <T s="subhead" c={color.text2} style={{ marginTop: space.xs, marginBottom: space.l }}>
          {sub}
        </T>
        <Field label="Search" icon={Search} pill placeholder="Brand or model" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0, marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
        {[null, ...BRANDS].map((b) => (
          <Chip key={b ?? "all"} title={b ?? "All"} label={b ?? "All brands"} on={b === brand} onPress={() => setBrand(b)} />
        ))}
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
            No vehicle matches. Check the spelling, or add it yourself below.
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
        <Button title={picked ? `${action} ${picked.model}` : "Choose a vehicle"} disabled={!picked} onPress={() => picked && onNext(picked)} />
        <Link title="My vehicle is not listed" onPress={() => setOwn(true)} />
      </View>
    </View>
  );
}

function OwnVehicle({ onBack, onNext }: { onBack: () => void; onNext: (v: Vehicle) => void }) {
  const [brand, setBrand] = React.useState("");
  const [model, setModel] = React.useState("");
  const next = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const ok = brand.trim().length > 1 && model.trim().length > 0;
  const go = () => onNext({ brand: brand.trim(), model: model.trim() });
  return (
    <View style={{ padding: pad, paddingBottom: space.s }}>
      <T s="title2">Add your vehicle</T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        Write the brand and model as on your registration certificate (RC).
      </T>
      <View style={{ gap: space.m, marginTop: space.xl }}>
        <Field label="Brand" placeholder="Brand" value={brand} onChangeText={setBrand} maxLength={30} autoFocus autoCapitalize="words" autoCorrect={false} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => next.current?.focus()} />
        <Field ref={next} label="Model" placeholder="Model" value={model} onChangeText={setModel} maxLength={30} autoCapitalize="words" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => ok && go()} />
        <Button title="Continue" disabled={!ok} onPress={go} />
      </View>
      <Link title="Back to the list" onPress={onBack} />
    </View>
  );
}
