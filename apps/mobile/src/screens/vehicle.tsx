import * as React from "react";
import { FlatList, ScrollView, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Check, ChevronDown, ChevronUp, Plus, Search } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Chip, Tick } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, space } from "@/ui/tokens";
import { BRANDS, carFacts, carName, findModels, type Model, type Vehicle } from "@/data/vehicles";

/** Choosing a vehicle: the model, then its variant. It cannot be skipped: one that is not in the list is typed in (the plus at the top). */
export function VehicleStep({ title = "Select your vehicle", action = "Continue with", onNext }: { title?: string; action?: string; onNext: (v: Vehicle) => void }) {
  const [picked, onPick] = React.useState<Vehicle | null>(null);
  const [own, setOwn] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [brand, setBrand] = React.useState<string | null>(null);
  /** the model whose variants are shown */
  const [open, setOpen] = React.useState<string | null>(null);
  const list = React.useMemo(() => findModels(q, brand), [q, brand]);
  if (own) return <OwnVehicle onBack={() => setOwn(false)} onNext={onNext} />;
  const pick = (v: Vehicle) => {
    haptic.pick();
    onPick(picked && carName(picked) === carName(v) ? null : v);
  };
  return (
    <View style={{ flex: 1, paddingTop: pad }}>
      <View style={{ paddingHorizontal: pad }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, marginBottom: space.m }}>
          <T s="title2" style={{ flex: 1 }}>
            {title}
          </T>
          <Circle icon={Plus} label="My vehicle is not in the list: add it yourself" onPress={() => setOwn(true)} inCard />
        </View>
        <Field label="Search" icon={Search} pill placeholder="Brand, model or variant" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0, marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: pad }}>
        {[null, ...BRANDS].map((b) => (
          <Chip key={b ?? "all"} title={b ?? "All"} label={b ?? "All brands"} on={b === brand} onPress={() => setBrand(b)} />
        ))}
      </ScrollView>
      <FlatList
        data={list}
        keyExtractor={(m) => `${m.brand} ${m.model}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        indicatorStyle="white"
        style={{ flex: 1, marginTop: space.m }}
        contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: space.l }}
        extraData={[open, picked]}
        ListEmptyComponent={
          <T s="subhead" c={color.text2} center style={{ paddingVertical: space.xxl }}>
            No vehicle matches. Check the spelling, or add it yourself with the plus at the top.
          </T>
        }
        renderItem={({ item }) => (
          <ModelRow
            m={item}
            // a search that leaves one model shows its variants at once
            open={open === item.model || (!!q && list.length === 1)}
            picked={picked}
            onOpen={() => {
              haptic.pick();
              setOpen(open === item.model ? null : item.model);
            }}
            onPick={pick}
          />
        )}
      />
      <View style={{ padding: space.l, borderTopWidth: 1, borderTopColor: color.line }}>
        {picked?.variant ? (
          <T s="footnote" c={color.text2} center numberOfLines={1} style={{ marginBottom: space.s }}>
            {[picked.variant, carFacts(picked)].filter(Boolean).join(" · ")}
          </T>
        ) : null}
        <Button title={picked ? `${action} ${picked.model}` : "Choose your variant"} disabled={!picked} onPress={() => picked && onNext(picked)} />
      </View>
    </View>
  );
}

function ModelRow({ m, open, picked, onOpen, onPick }: { m: Model; open: boolean; picked: Vehicle | null; onOpen: () => void; onPick: (v: Vehicle) => void }) {
  const mine = picked?.brand === m.brand && picked.model === m.model;
  const Arrow = open ? ChevronUp : ChevronDown;
  /** for who does not know the variant: the model alone is enough */
  const all: Vehicle[] = [...m.variants, { brand: m.brand, model: m.model }];
  const many = `${m.variants.length} ${m.variants.length === 1 ? "variant" : "variants"}`;
  return (
    <View>
      <Press label={`${m.brand} ${m.model}, ${many}`} selected={open} buzz={false} onPress={onOpen}>
        <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.m }}>
          <View style={{ flex: 1 }}>
            <T s="headline">{m.model}</T>
            <T s="footnote" c={mine ? color.greenText : color.text2} numberOfLines={1}>
              {mine ? (picked.variant ?? "Variant not known") : `${m.brand} · ${many}`}
            </T>
          </View>
          {mine ? <Check size={18} color={color.greenText} /> : null}
          <Arrow size={20} color={color.text3} />
        </View>
      </Press>
      {open ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)", marginHorizontal: -space.s, marginBottom: space.m }}>
          {all.map((v, i) => {
            const on = !!picked && carName(picked) === carName(v);
            return (
              <Press key={carName(v)} label={[v.variant ?? "I do not know the variant", carFacts(v)].filter(Boolean).join(", ")} selected={on} buzz={false} onPress={() => onPick(v)}>
                <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.m, borderTopWidth: i ? 0.5 : 0, borderTopColor: "rgba(255,255,255,0.18)" }}>
                  <View style={{ flex: 1, paddingVertical: space.s }}>
                    <T s="subhead" c={v.variant ? color.text : color.text2} style={{ fontFamily: "Poppins_500Medium" }}>
                      {v.variant ?? "I do not know the variant"}
                    </T>
                    {carFacts(v) ? (
                      <T s="caption" c={color.text2}>
                        {carFacts(v)}
                      </T>
                    ) : null}
                  </View>
                  <Tick on={on} />
                </View>
              </Press>
            );
          })}
        </Animated.View>
      ) : null}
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
