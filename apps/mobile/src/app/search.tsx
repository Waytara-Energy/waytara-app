import * as React from "react";
import { FlatList, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Lock, MapPinOff, Search as Glass } from "lucide-react-native";
import { FILTERS, findChargers, kmText, placeText, rupees, type Charger, type Filter } from "@/data/chargers";
import { gstPct } from "@/data/money";
import { useStore } from "@/data/store";
import { State } from "@/screens/chargers";
import { goBack } from "@/ui/back";
import { Press } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Empty, Page } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, margin, pad, space } from "@/ui/tokens";

export default function Search() {
  const router = useRouter();
  const { setAsk, favs, km, chargers } = useStore();
  const [q, setQ] = React.useState("");
  const [on, setOn] = React.useState<Filter[]>([]);
  const inset = useSafeAreaInsets();
  const list = React.useMemo(() => findChargers(q, on, chargers, km), [q, on, chargers, km]);
  // without a location there is no nearest one
  const near = list.some((c) => Number.isFinite(km(c)));
  const mine = React.useMemo(() => (q || on.length ? [] : list.filter((c) => favs.includes(c.id))), [q, on, list, favs]);
  // one flat list: a heading, then its chargers as one rounded group (top and end rows round the corners)
  const rows = React.useMemo(() => {
    const out: Row[] = [];
    const add = (head: string, cs: Charger[]) => {
      if (!cs.length) return;
      out.push({ key: `h-${head}`, head, first: !out.length });
      cs.forEach((c, i) => out.push({ key: `${head}-${c.id}`, c, top: i === 0, end: i === cs.length - 1 }));
    };
    add("Favourites", mine);
    add(near ? "Nearest first" : "Chargers", list);
    return out;
  }, [mine, list, near]);
  const open = (c: Charger) => {
    setAsk({ charger: c.id });
    goBack(router);
  };
  return (
    <Page
      title="Search"
      plain
      head={
        <View style={{ paddingTop: space.l }}>
          <View style={{ paddingHorizontal: margin }}>
            <Field label="Search" icon={Glass} pill placeholder="Place, site or charger" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: space.m }} contentContainerStyle={{ gap: space.s, paddingHorizontal: margin }}>
            {FILTERS.map(([f, title]) => (
              <Chip key={f} title={title} on={on.includes(f)} onPress={() => setOn((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} />
            ))}
          </ScrollView>
        </View>
      }
    >
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item: r }) => (r.head ? <Head title={r.head} first={r.first} /> : <Found c={r.c!} km={km(r.c!)} top={r.top} end={r.end} onPress={() => open(r.c!)} />)}
        // only what is on the screen is drawn, so the page opens and closes at once however many chargers there are
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        indicatorStyle="white"
        contentContainerStyle={{ padding: margin, paddingTop: space.l, paddingBottom: Math.max(inset.bottom, margin) }}
        ListEmptyComponent={<Empty icon={MapPinOff} title="No charger matches" text="Check the spelling, or take a filter off." />}
      />
    </Page>
  );
}

type Row = { key: string; head?: string; first?: boolean; c?: Charger; top?: boolean; end?: boolean };

function Head({ title, first }: { title: string; first?: boolean }) {
  return (
    <T s="footnote" c={color.text2} accessibilityRole="header" style={{ marginLeft: space.l, marginBottom: space.s, marginTop: first ? 0 : pad }}>
      {title}
    </T>
  );
}

const Found = React.memo(function Found({ c, km, top, end, onPress }: { c: Charger; km: number; top?: boolean; end?: boolean; onPress: () => void }) {
  const r = pad;
  return (
    <View style={{ backgroundColor: color.solid, borderColor: color.line, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: top ? 1 : 0, borderBottomWidth: end ? 1 : 0, borderTopLeftRadius: top ? r : 0, borderTopRightRadius: top ? r : 0, borderBottomLeftRadius: end ? r : 0, borderBottomRightRadius: end ? r : 0, borderCurve: "continuous", overflow: "hidden" }}>
      {top ? null : <View style={{ height: 1, marginLeft: space.l, backgroundColor: color.line }} />}
    <Press label={`${c.site}, ${c.label}, ${kmText(km)}`} onPress={onPress} buzz={false}>
      <View style={{ paddingHorizontal: space.l, paddingVertical: space.m, gap: space.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {c.private ? <Lock size={14} color={color.text2} /> : null}
          <T s="headline" numberOfLines={1} style={{ flex: 1 }}>
            {c.site}
          </T>
          <T s="headline">{c.allowance ? "Free" : c.noPrice ? "No price" : rupees(c.price)}</T>
          {c.allowance || c.noPrice ? null : (
            <T s="footnote" c={color.text2} style={{ marginLeft: -4 }}>
              /kWh{gstPct(c.gst) ? " + GST" : ""}
            </T>
          )}
        </View>
        <T s="footnote" c={color.text2} numberOfLines={1}>
          {placeText(c)}
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
          <State c={c} />
          <T s="footnote" c={color.text2}>
            {[kmText(km), c.kw && `${c.kw} kW`].filter(Boolean).map((x) => `· ${x}`).join(" ")}
          </T>
        </View>
      </View>
    </Press>
    </View>
  );
});
