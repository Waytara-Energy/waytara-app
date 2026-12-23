import * as React from "react";
import { ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { Lock, MapPinOff, Search as Glass } from "lucide-react-native";
import { FILTERS, findChargers, kmText, placeText, rupees, type Charger, type Filter } from "@/data/chargers";
import { useStore } from "@/data/store";
import { State } from "@/screens/chargers";
import { goBack } from "@/ui/back";
import { Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Empty, Group, Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, margin, space } from "@/ui/tokens";

export default function Search() {
  const router = useRouter();
  const { setAsk, favs, km, chargers } = useStore();
  const [q, setQ] = React.useState("");
  const [on, setOn] = React.useState<Filter[]>([]);
  const list = findChargers(q, on, chargers, km);
  // without a location there is no nearest one
  const near = list.some((c) => Number.isFinite(km(c)));
  const mine = q || on.length ? [] : list.filter((c) => favs.includes(c.id));
  const open = (c: Charger) => {
    setAsk({ charger: c.id });
    goBack(router);
  };
  return (
    <Page
      title="Search"
      head={
        <View style={{ paddingTop: space.l }}>
          <View style={{ paddingHorizontal: margin }}>
            <Field label="Search" icon={Glass} pill placeholder="Place, site or charger" value={q} onChangeText={setQ} autoFocus autoCorrect={false} returnKeyType="search" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: margin }}>
            {FILTERS.map(([f, title]) => (
              <Chip key={f} title={title} on={on.includes(f)} onPress={() => setOn((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} />
            ))}
          </ScrollView>
        </View>
      }
    >
      {mine.length ? (
        <Group title="Favourites">
          {mine.map((c) => (
            <Found key={c.id} c={c} onPress={() => open(c)} />
          ))}
        </Group>
      ) : null}
      {list.length ? (
        <Group title={near ? "Nearest first" : "Chargers"}>
          {list.map((c) => (
            <Found key={c.id} c={c} onPress={() => open(c)} />
          ))}
        </Group>
      ) : (
        <Empty icon={MapPinOff} title="No charger matches" text="Check the spelling, or take a filter off." />
      )}
    </Page>
  );
}

function Found({ c, onPress }: { c: Charger; onPress: () => void }) {
  const { km } = useStore();
  return (
    <Press label={`${c.site}, ${c.label}, ${kmText(km(c))}`} onPress={onPress} buzz={false}>
      <View style={{ paddingHorizontal: space.l, paddingVertical: space.m, gap: space.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {c.private ? <Lock size={14} color={color.text2} /> : null}
          <T s="headline" numberOfLines={1} style={{ flex: 1 }}>
            {c.site}
          </T>
          <T s="headline">{c.allowance ? "Free" : c.noPrice ? "No price" : rupees(c.price)}</T>
          {c.allowance || c.noPrice ? null : (
            <T s="footnote" c={color.text2} style={{ marginLeft: -4 }}>
              /kWh
            </T>
          )}
        </View>
        <T s="footnote" c={color.text2} numberOfLines={1}>
          {placeText(c)}
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
          <State c={c} />
          <T s="footnote" c={color.text2}>
            {[kmText(km(c)), c.kw && `${c.kw} kW`].filter(Boolean).map((x) => `· ${x}`).join(" ")}
          </T>
        </View>
      </View>
    </Press>
  );
}
