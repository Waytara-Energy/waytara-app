import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { mayEditOffer, offerText, plural, seesOffer, unitOf, type Offer, type OfferKind } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Chips, NotYours } from "@/ui/manage-parts";
import { Group, Page, Row } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const KINDS: [OfferKind, string, string][] = [
  ["pct", "% off", "Percent off the charger's price"],
  ["price", "Lower price", "A price per kWh instead of the usual one"],
  ["free", "Free kWh", "Free kWh per person per day"],
];
const DAYS: [Offer["days"], string][] = [
  ["all", "Every day"],
  ["weekdays", "Mon to Fri"],
  ["weekends", "Sat and Sun"],
];
const HOURS: [string, [number, number] | null][] = [
  ["Any time", null],
  ["11 to 5", [660, 1020]],
  ["After 9 pm", [1260, 1439]],
  ["Night, 10 to 6", [1320, 360]],
];
const UNTIL: [string, number | null][] = [
  ["No end", null],
  ["Today", 0],
  ["7 days", 7],
  ["30 days", 30],
];

/** One offer: what it gives, to whom, when and for how long. "new" makes one. */
export default function OfferPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const m = useManage();
  const { site, seat } = m;
  const old = site.offers.find((o) => o.id === id) ?? null;
  const unitOnly = seat.role === "unit" ? (seat.unitId ?? null) : null;
  const may = mayEditOffer(seat, old);

  const [title, setTitle] = React.useState(old?.title ?? "");
  const [kind, setKind] = React.useState<OfferKind>(old?.kind ?? "pct");
  const [value, setValue] = React.useState(old ? String(old.value) : "");
  const [who, setWho] = React.useState<Offer["who"]>(old?.who ?? (unitOnly ? { unit: unitOnly } : { all: true }));
  const [days, setDays] = React.useState<Offer["days"]>(old?.days ?? "all");
  const [hours, setHours] = React.useState<[number, number] | null>(old?.hours ?? null);
  const [until, setUntil] = React.useState<number | null>(old?.until ?? null);
  const [cap, setCap] = React.useState(old?.cap?.toString() ?? "");

  if (id !== "new" && !old) return <Page back="/manage" title="Not found" />;
  if ((old && !seesOffer(seat, old)) || (!old && !may)) return <NotYours />;
  if (!may && old)
    return (
      <Page back="/manage" title={old.title}>
        <Group note="Only the one who made this offer can change it.">
          <Row title="Gives" sub={offerText(old)} />
          <Row title="Used" value={`${old.used} times`} />
        </Group>
      </Page>
    );

  const save = () => {
    const n = Number(value.replace(",", "."));
    const c = cap.trim() ? Number(cap) : null;
    if (!title.trim()) return say("Give it a name", "Drivers see it on the charger, e.g. “Weekday shoppers”.");
    if (kind === "pct" && !(n > 0 && n < 100)) return say("Check the discount", "Between 1 and 99 percent.");
    if (kind === "price" && !(n > 0 && n <= 100)) return say("Check the price", "Between ₹1 and ₹100 per kWh.");
    if (kind === "free" && !(n > 0 && n <= 100)) return say("Check the kWh", "Between 1 and 100 kWh.");
    if (c !== null && !(c > 0)) return say("Check the cap", "A number, or empty for no cap.");
    m.saveOffer({ id: old?.id ?? `o${Date.now()}`, title: title.trim(), kind, value: n, who, days, hours, until, cap: c, by: unitOnly ?? old?.by ?? null, on: old?.on ?? true, used: old?.used ?? 0 });
    goBack(router, "/manage");
  };

  const labels = Array.from(new Set(site.people.map((p) => p.label)));
  const units = unitOnly ? site.units.filter((u) => u.id === unitOnly) : site.units;
  const sameWho = (w: Offer["who"]) => JSON.stringify(w) === JSON.stringify(who);
  const payer = unitOnly ? unitOf(site, unitOnly)?.name : old?.by ? unitOf(site, old.by)?.name : site.name;

  return (
    <Page back="/manage" title={old ? old.title : "New offer"} foot={<Button title={old ? "Save" : "Start the offer"} onPress={save} />}>
      <Field label="Name of the offer" placeholder="Name, e.g. Weekday shoppers" value={title} onChangeText={setTitle} maxLength={40} />

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          What it gives
        </T>
        <Chips>
          {KINDS.map(([k, t]) => (
            <Chip key={k} title={t} on={kind === k} onPress={() => setKind(k)} />
          ))}
        </Chips>
        <Field label={KINDS.find((k) => k[0] === kind)![2]} lead={kind === "pct" ? "%" : kind === "price" ? "₹" : "kWh"} placeholder={kind === "pct" ? "20" : kind === "price" ? "14" : "5"} value={value} onChangeText={(v) => setValue(v.replace(/[^\d.,]/g, ""))} keyboardType="decimal-pad" maxLength={5} />
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          For whom
        </T>
        <Chips>
          {unitOnly ? null : <Chip title="Everyone" on={sameWho({ all: true })} onPress={() => setWho({ all: true })} />}
          {units.map((u) => (
            <Chip key={u.id} title={unitOnly ? "Our people and customers" : u.name} on={sameWho({ unit: u.id })} onPress={() => setWho({ unit: u.id })} />
          ))}
          {unitOnly
            ? null
            : labels.map((l) => (
                <Chip key={l} title={plural(l)} on={sameWho({ label: l })} onPress={() => setWho({ label: l })} />
              ))}
        </Chips>
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          Days and hours
        </T>
        <Chips>
          {DAYS.map(([d, t]) => (
            <Chip key={d} title={t} on={days === d} onPress={() => setDays(d)} />
          ))}
        </Chips>
        <Chips>
          {HOURS.map(([t, h]) => (
            <Chip key={t} title={t} on={JSON.stringify(hours) === JSON.stringify(h)} onPress={() => setHours(h)} />
          ))}
        </Chips>
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          For how long
        </T>
        <Chips>
          {UNTIL.map(([t, d]) => (
            <Chip key={t} title={t} on={until === d} onPress={() => setUntil(d)} />
          ))}
        </Chips>
      </View>

      <Field label="Most per person per day, in kWh" placeholder="Most kWh per person a day (empty: no cap)" value={cap} onChangeText={(v) => setCap(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={4} />

      <T s="footnote" c={color.text3}>
        Paid for by {payer}. Drivers see the offer on the charger and on their receipt.
      </T>

      {old ? (
        <Group>
          <Row title="Running" toggle={old.on} onToggle={(on) => m.saveOffer({ ...old, on })} />
          <Row
            icon={Trash2}
            tint={color.red}
            title="Delete the offer"
            onPress={() =>
              sure(`Delete “${old.title}”?`, "Charges that used it keep their price.", "Delete", () => {
                m.removeOffer(old.id);
                goBack(router, "/manage");
              })
            }
          />
        </Group>
      ) : null}
    </Page>
  );
}
