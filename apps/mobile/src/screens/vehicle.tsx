import * as React from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn } from "react-native-reanimated";
import { ArrowLeft, Check, ChevronDown, ChevronUp, Plus, Search } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Chip, Tick } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, edge, pad, radius, space, widest } from "@/ui/tokens";
import { CarPictureView } from "@/ui/car-picture";
import { BRANDS, carFacts, carName, findModels, plateOf, type Model, type Vehicle } from "@/data/vehicles";

/** Choosing a vehicle: the model, then its variant. It cannot be skipped: one that is not in the list is typed in (the plus at the top).
 * Then its number plate, in a small card of its own. onBack: a back button next to the title (a page of its own has it). */
export function VehicleStep({ title = "Select your vehicle", action = "Continue with", onNext, onBack }: { title?: string; action?: string; onNext: (v: Vehicle) => void; onBack?: () => void }) {
  const [picked, onPick] = React.useState<Vehicle | null>(null);
  const [own, setOwn] = React.useState(false);
  /** the car chosen, waiting for its number plate */
  const [chosen, setChosen] = React.useState<Vehicle | null>(null);
  const [q, setQ] = React.useState("");
  const [brand, setBrand] = React.useState<string | null>(null);
  /** the model whose variants are shown */
  const [open, setOpen] = React.useState<string | null>(null);
  const list = React.useMemo(() => findModels(q, brand), [q, brand]);
  if (chosen) return <PlateStep car={chosen} onBack={() => setChosen(null)} onNext={(plate) => onNext(plate ? { ...chosen, plate } : chosen)} />;
  if (own) return <OwnVehicle onBack={() => setOwn(false)} onNext={setChosen} />;
  const pick = (v: Vehicle) => {
    haptic.pick();
    onPick(picked && carName(picked) === carName(v) ? null : v);
  };
  return (
    <View style={{ flex: 1, paddingTop: pad }}>
      <View style={{ paddingHorizontal: pad }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, marginBottom: space.m }}>
          {onBack ? <Circle icon={ArrowLeft} label="Back" onPress={onBack} inCard /> : null}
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
        <Button title={picked ? `${action} ${picked.model}` : "Choose your variant"} disabled={!picked} onPress={() => picked && setChosen(picked)} />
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
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back to the list" onPress={onBack} inCard />
        <T s="title2" style={{ flex: 1 }}>
          Add your vehicle
        </T>
      </View>
      <View style={{ gap: space.m, marginTop: space.xl }}>
        <Field label="Brand" placeholder="Brand" value={brand} onChangeText={setBrand} maxLength={30} autoFocus autoCapitalize="words" autoCorrect={false} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => next.current?.focus()} />
        <Field ref={next} label="Model" placeholder="Model" value={model} onChangeText={setModel} maxLength={30} autoCapitalize="words" autoCorrect={false} returnKeyType="done" onSubmitEditing={() => ok && go()} />
        <Button title="Continue" disabled={!ok} onPress={go} />
      </View>
    </View>
  );
}

/** Up to 10 letters and numbers, as on Indian plates: TN09AB1234, 22BH1234AB */
const PLATE_MAX = 10;
/** where a small gap goes, like the parts of a plate: TN 09 AB 1234 */
const PLATE_GAPS = new Set([2, 4, 6]);

/** The number plate of the car just chosen, typed into boxes like a code. Written in capitals; it can be added later too. */
function PlateStep({ car, onBack, onNext }: { car: Vehicle; onBack: () => void; onNext: (plate: string | null) => void }) {
  const [text, setText] = React.useState(car.plate?.replace(/[^A-Z0-9]/g, "") ?? "");
  const box = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const plate = text.length >= 4 ? plateOf(text) : null;
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back" onPress={onBack} inCard />
        <T s="title2" style={{ flex: 1 }}>
          Number plate
        </T>
      </View>
      <CarPictureView car={car} width="70%" style={{ alignSelf: "center", marginTop: space.l }} />
      <T s="headline" center numberOfLines={1} style={{ marginTop: space.s }}>
        {carName(car)}
      </T>
      <Press label={`Number plate, ${text || "empty"}`} buzz={false} onPress={() => box.current?.focus()}>
        <View style={{ flexDirection: "row", justifyContent: "center", marginTop: space.xl }}>
          {Array.from({ length: PLATE_MAX }, (_, i) => {
            const ch = text[i];
            const here = i === Math.min(text.length, PLATE_MAX - 1);
            return (
              <View
                key={i}
                style={{
                  flex: 1,
                  maxWidth: 30,
                  height: 42,
                  marginLeft: i === 0 ? 0 : PLATE_GAPS.has(i) ? 10 : 4,
                  borderRadius: 8,
                  borderCurve: "continuous",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(255,255,255,0.06)",
                  borderWidth: 1.5,
                  borderColor: here ? color.green : ch ? "rgba(255,255,255,0.28)" : color.line,
                }}
              >
                <T s="headline" style={{ fontFamily: "Poppins_600SemiBold" }}>
                  {ch ?? ""}
                </T>
              </View>
            );
          })}
        </View>
      </Press>
      <TextInput
        ref={box}
        value={text}
        onChangeText={(t) => setText(t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, PLATE_MAX))}
        autoFocus
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        keyboardType="visible-password"
        maxLength={PLATE_MAX}
        returnKeyType="done"
        onSubmitEditing={() => plate && onNext(plate)}
        caretHidden
        accessibilityLabel="Number plate"
        style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
      />
      <View style={{ gap: space.s, marginTop: space.xl }}>
        <Button title="Continue" disabled={!plate} onPress={() => plate && onNext(plate)} />
        <Link title={car.plate ? "Remove the number plate" : "Add it later"} onPress={() => onNext(null)} />
      </View>
    </View>
  );
}

/** The same number plate card over the Vehicles list, for a car that is already saved. */
export function PlateSheet({ car, onClose, onSave }: { car: Vehicle | null; onClose: () => void; onSave: (plate: string | null) => void }) {
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={!!car} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}>
        <Press label="Close" buzz={false} onPress={onClose} style={{ flex: 1 }}>
          <View style={{ flex: 1 }} />
        </Press>
        <View style={{ paddingHorizontal: edge, paddingBottom: Math.max(inset.bottom + space.xs, edge), alignItems: "center" }}>
          <View style={{ width: "100%", maxWidth: widest.card, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
            {car ? <PlateStep car={car} onBack={onClose} onNext={onSave} /> : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
