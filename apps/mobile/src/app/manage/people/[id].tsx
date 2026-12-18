import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pause, Trash2 } from "lucide-react-native";
import { chargersOf, mayEdit, personText, phoneFor, seesPerson, unitOf, type Billing, type Person } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Chips, NotYours } from "@/ui/manage-parts";
import { Choice, Group, Page, Row } from "@/ui/page";
import { Bar, Chip } from "@/ui/parts";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const LABELS = ["Employee", "Customer", "Resident", "Family", "Guest", "Staff", "Visitor"];
const PRICES: [Billing["kind"], string][] = [
  ["free", "Free"],
  ["usual", "Usual price"],
  ["discount", "% off"],
  ["price", "Own price"],
  ["bill", "Monthly bill"],
];
const HOURS: [string, [number, number] | null][] = [
  ["Any time", null],
  ["Daytime, 8 to 8", [480, 1200]],
  ["Night, 10 to 6", [1320, 360]],
];
const FOR: [string, number | null][] = [
  ["No end", null],
  ["Today", 0],
  ["3 days", 3],
  ["7 days", 7],
  ["30 days", 30],
];

const num = (t: string) => {
  const n = Number(t.replace(",", "."));
  return t.trim() === "" ? null : n > 0 ? n : NaN;
};

/** One number on the list: who, which chargers, the price, limits and for how long. "new" adds one. */
export default function PersonPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const m = useManage();
  const { site, seat } = m;
  const old = site.people.find((p) => p.id === id) ?? null;
  const isNew = id === "new";
  const mine = seat.role === "unit" ? unitOf(site, seat.unitId) : null;
  const may = mayEdit(seat, old) && (isNew || !!old);
  const usual = Math.min(...site.chargers.map((c) => c.price));

  const [name, setName] = React.useState(old?.name ?? "");
  const [phone, setPhone] = React.useState(old?.phone ?? "");
  const [label, setLabel] = React.useState(old?.label ?? (site.kind === "apartment" ? "Resident" : "Employee"));
  const [unitId, setUnitId] = React.useState<string | null>(old?.unitId ?? mine?.id ?? null);
  const [chargers, setChargers] = React.useState<string[] | null>(old?.chargers ?? null);
  const [kind, setKind] = React.useState<Billing["kind"]>(old?.billing.kind ?? "free");
  const [amount, setAmount] = React.useState(old ? (old.billing.kind === "discount" ? String(old.billing.pct) : old.billing.kind === "price" || old.billing.kind === "bill" ? String(old.billing.price) : "") : "");
  const [day, setDay] = React.useState(old?.day?.toString() ?? "");
  const [month, setMonth] = React.useState(old?.month?.toString() ?? "");
  const [hours, setHours] = React.useState<[number, number] | null>(old?.hours ?? null);
  const [until, setUntil] = React.useState<number | null>(old?.until ?? null);
  const [after, setAfter] = React.useState<Person["after"]>(old?.after ?? "stop");

  // the chargers this number can be given: the unit's, and of those only the ones this person may see
  const inUnit = unitOf(site, unitId);
  const pool = chargersOf(site, seat).filter((c) => !inUnit || inUnit.chargers.includes(c.id));
  if ((old && !seesPerson(site, seat, old)) || (isNew && !may)) return <NotYours />;
  if (!isNew && !old) {
    return (
      <Page back="/manage" title="Not found">
        <T s="body" c={color.text2}>
          This number is not on the list any more.
        </T>
      </Page>
    );
  }

  if (!may && old) {
    const u = unitOf(site, old.unitId);
    return (
      <Page back="/manage" title={old.name}>
        <Group note="Only the site's owner, its manager or the unit's admin can change this.">
          <Row title="Number" value={phoneFor(old.phone, false)} />
          <Row title="Who" value={old.label} />
          {u ? <Row title="Unit" value={u.name} /> : null}
          <Row title="Price and limits" sub={personText(old, usual)} />
        </Group>
      </Page>
    );
  }

  const save = () => {
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!name.trim()) return say("Add a name");
    if (!/^[6-9]\d{9}$/.test(digits)) return say("Check the number", "A 10-digit Indian mobile number.");
    if (site.people.some((p) => p.phone === digits && p.id !== old?.id)) return say("Already on the list", "This number is on the list already.");
    const a = num(amount);
    const [d, mo] = [num(day), num(month)];
    if (Number.isNaN(d) || Number.isNaN(mo)) return say("Check the limits", "A number of kWh, or empty for no limit.");
    let billing: Billing = { kind: "free" };
    if (kind === "usual") billing = { kind: "usual" };
    else if (kind === "discount") {
      if (!(a && a > 0 && a < 100)) return say("Check the discount", "Between 1 and 99 percent.");
      billing = { kind: "discount", pct: a };
    } else if (kind === "price" || kind === "bill") {
      if (!(a && a > 0 && a <= 100)) return say("Check the price", "Between ₹1 and ₹100 per kWh.");
      billing = { kind, price: a };
    }
    m.savePerson({
      id: old?.id ?? `p${Date.now()}`,
      name: name.trim(),
      phone: digits,
      label,
      unitId,
      chargers: chargers?.filter((c) => pool.some((x) => x.id === c)).length ? chargers.filter((c) => pool.some((x) => x.id === c)) : null,
      billing,
      day: d,
      month: mo,
      until,
      hours,
      after,
      paused: old?.paused ?? false,
      used: old?.used ?? { day: 0, month: 0 },
    });
    goBack(router, "/manage");
  };

  const pick = (cid: string) => setChargers((now) => (now?.includes(cid) ? now.filter((x) => x !== cid) : [...(now ?? []), cid]));

  return (
    <Page back="/manage" title={isNew ? "Add a number" : old!.name} foot={<Button title={isNew ? "Add" : "Save"} onPress={save} />}>
      {old?.asks ? (
        <Group title="Asked for more" note="Their limit for today is used.">
          <View style={{ padding: space.l, gap: space.m }}>
            <T s="body">
              {old.name} asks for {old.asks} kWh more today.
            </T>
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Button title="Say no" quiet onPress={() => m.savePerson({ ...old, asks: undefined })} style={{ flex: 1 }} />
              <Button title={`Give ${old.asks} kWh`} onPress={() => m.savePerson({ ...old, asks: undefined, day: (old.day ?? 0) + old.asks! })} style={{ flex: 1 }} />
            </View>
          </View>
        </Group>
      ) : null}

      {old && (old.day || old.month) ? (
        <View style={{ gap: space.m }}>
          {old.day ? <Bar label="Today" used={old.used.day} of={old.day} /> : null}
          {old.month ? <Bar label="This month" used={old.used.month} of={old.month} /> : null}
        </View>
      ) : null}

      <View style={{ gap: space.m }}>
        <Field label="Name" placeholder="Name" value={name} onChangeText={setName} maxLength={60} />
        <Field label="Mobile number" lead="+91" placeholder="Mobile number" value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, ""))} keyboardType="phone-pad" maxLength={12} />
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          Who is this
        </T>
        <Chips>
          {LABELS.map((l) => (
            <Chip key={l} title={l} on={label === l} onPress={() => setLabel(l)} />
          ))}
        </Chips>
      </View>

      {!mine && site.units.length ? (
        <Group title="Belongs to" note="A unit's admin can then see and change this number too.">
          <Choice
            title="The site itself"
            on={unitId === null}
            onPress={() => {
              setUnitId(null);
              setChargers(null);
            }}
          />
          {site.units.map((u) => (
            <Choice
              key={u.id}
              title={u.name}
              sub={`${u.chargers.length} ${u.chargers.length === 1 ? "charger" : "chargers"}`}
              on={unitId === u.id}
              onPress={() => {
                setUnitId(u.id);
                setChargers(null);
              }}
            />
          ))}
        </Group>
      ) : null}

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          Chargers
        </T>
        <Chips>
          <Chip title="All of them" on={!chargers?.length} onPress={() => setChargers(null)} />
          {pool.map((c) => (
            <Chip key={c.id} title={c.name} on={!!chargers?.includes(c.id)} onPress={() => pick(c.id)} />
          ))}
        </Chips>
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          Price
        </T>
        <Chips>
          {PRICES.map(([k, t]) => (
            <Chip key={k} title={t} on={kind === k} onPress={() => setKind(k)} />
          ))}
        </Chips>
        {kind === "discount" || kind === "price" || kind === "bill" ? (
          <Field label={kind === "discount" ? "Discount in percent" : "Price per kWh"} lead={kind === "discount" ? "%" : "₹"} placeholder={kind === "discount" ? "25" : String(usual)} value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.,]/g, ""))} keyboardType="decimal-pad" maxLength={6} />
        ) : null}
        <T s="footnote" c={color.text3}>
          {kind === "free" ? "Nothing to pay within the limits." : kind === "usual" ? `The charger's own price, now from ₹${usual}/kWh.` : kind === "discount" ? "Off the charger's price. The site pays for the discount." : kind === "price" ? "Paid at each charge, at this price." : "Added up and billed once a month by the site, e.g. with the maintenance bill."}
        </T>
      </View>

      <View style={{ gap: space.m }}>
        <T s="footnote" c={color.text2}>
          Limits (empty: no limit)
        </T>
        <View style={{ flexDirection: "row", gap: space.m }}>
          <View style={{ flex: 1 }}>
            <Field label="kWh a day" placeholder="kWh a day" value={day} onChangeText={(v) => setDay(v.replace(/[^\d.,]/g, ""))} keyboardType="decimal-pad" maxLength={6} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="kWh a month" placeholder="kWh a month" value={month} onChangeText={(v) => setMonth(v.replace(/[^\d.,]/g, ""))} keyboardType="decimal-pad" maxLength={6} />
          </View>
        </View>
      </View>

      <View style={{ gap: space.s }}>
        <T s="footnote" c={color.text2}>
          When
        </T>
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
          {FOR.map(([t, d]) => (
            <Chip key={t} title={t} on={until === d} onPress={() => setUntil(d)} />
          ))}
        </Chips>
      </View>

      <Group title="When the limit is used">
        <Choice title="Stop charging" on={after === "stop"} onPress={() => setAfter("stop")} />
        <Choice title="Go on at the charger's price" sub="They pay for the rest themselves" on={after === "pay"} onPress={() => setAfter("pay")} />
      </Group>

      {old ? (
        <Group>
          <Row icon={Pause} title="Paused" sub="Cannot charge until you turn this off" toggle={old.paused} onToggle={(on) => m.savePerson({ ...old, paused: on })} />
          <Row
            icon={Trash2}
            tint={color.red}
            title="Remove from the list"
            onPress={() =>
              sure(`Remove ${old.name}?`, "They can no longer charge here for free or at their price.", "Remove", () => {
                m.removePerson(old.id);
                goBack(router, "/manage");
              })
            }
          />
        </Group>
      ) : null}
    </Page>
  );
}
