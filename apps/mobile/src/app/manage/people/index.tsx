import * as React from "react";
import { ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Plus, Search, UserRound, UsersRound } from "lucide-react-native";
import { mayEdit, peopleOf, personText, phoneFor, unitOf } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Empty, Group, Page, Row } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { color, space } from "@/ui/tokens";

/** The whitelist: who may charge here, on which chargers, at what price and how much. A unit admin sees only the unit's own people. */
export default function People() {
  const router = useRouter();
  const { site, seat } = useManage();
  const [find, setFind] = React.useState("");
  const [only, setOnly] = React.useState<string>("all");
  const all = peopleOf(site, seat);
  const usual = Math.min(...site.chargers.map((c) => c.price));
  const full = seat.role === "owner" || seat.role === "manager" || seat.role === "unit";
  const q = find.trim().toLowerCase();
  const shown = all.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q) && !p.phone.includes(q.replace(/\D/g, "") || "#")) return false;
    if (only === "paused") return p.paused;
    if (only === "asks") return !!p.asks;
    if (only.startsWith("u:")) return p.unitId === only.slice(2);
    return true;
  });
  const units = seat.role === "unit" ? [] : site.units.filter((u) => all.some((p) => p.unitId === u.id));
  return (
    <Page
      title={seat.role === "unit" ? "Our people" : "Who may charge"}
      foot={mayEdit(seat, null) ? <Button title="Add a number" icon={Plus} onPress={() => router.push("/manage/people/new")} /> : undefined}
      head={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s, paddingHorizontal: 16, paddingTop: space.m }}>
          <Chip title={`All ${all.length}`} on={only === "all"} onPress={() => setOnly("all")} />
          {all.some((p) => p.asks) ? <Chip title="Asked for more" on={only === "asks"} onPress={() => setOnly("asks")} /> : null}
          {all.some((p) => p.paused) ? <Chip title="Paused" on={only === "paused"} onPress={() => setOnly("paused")} /> : null}
          {units.map((u) => (
            <Chip key={u.id} title={u.name} on={only === `u:${u.id}`} onPress={() => setOnly(`u:${u.id}`)} />
          ))}
        </ScrollView>
      }
    >
      <Field label="Find a name or number" icon={Search} placeholder="Name or number" value={find} onChangeText={setFind} pill />
      {shown.length ? (
        <Group note={seat.role === "unit" ? "Only your own people are listed. They charge on your chargers, within your limits." : "Numbers not on this list pay the charger's price, where it is public."}>
          {shown.map((p) => {
            const u = unitOf(site, p.unitId);
            return (
              <Row
                key={p.id}
                icon={UserRound}
                tint={p.paused ? color.text3 : undefined}
                title={`${p.name}${p.paused ? " (paused)" : ""}`}
                sub={[phoneFor(p.phone, full), p.label, u && seat.role !== "unit" ? u.name : null].filter(Boolean).join(" · ") + `\n${personText(p, usual)}`}
                value={p.asks ? `+${p.asks} kWh?` : p.month ? `${Math.round(p.used.month)}/${p.month}` : `${Math.round(p.used.month)} kWh`}
                valueTint={p.asks ? color.amber : undefined}
                onPress={() => router.push(`/manage/people/${p.id}`)}
              />
            );
          })}
        </Group>
      ) : (
        <Empty icon={UsersRound} title={q ? "Nobody found" : "Nobody yet"} text={q ? "Try another name or number." : "Add the numbers that may charge here."} />
      )}
    </Page>
  );
}
