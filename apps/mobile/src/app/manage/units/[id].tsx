import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BadgePercent, Trash2, UserRound } from "lucide-react-native";
import { mayEditUnit, mayOpen, offerText, personText, phoneFor, seesPerson, seesUnit, UNIT_NAME } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Chips, NotYours } from "@/ui/manage-parts";
import { Group, Page, Row } from "@/ui/page";
import { Bar, Chip } from "@/ui/parts";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** One store, flat, room or team: its admin, its chargers, its monthly cap, and what its admin did. "new" adds one. */
export default function UnitPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const m = useManage();
  const { site, seat } = m;
  const old = site.units.find((u) => u.id === id) ?? null;
  const names = UNIT_NAME[site.kind];
  const may = mayEditUnit(seat);
  const [name, setName] = React.useState(old?.name ?? "");
  const [admin, setAdmin] = React.useState(old?.admin.name ?? "");
  const [phone, setPhone] = React.useState(old?.admin.phone ?? "");
  const [chargers, setChargers] = React.useState<string[]>(old?.chargers ?? []);
  const [cap, setCap] = React.useState(old?.month?.toString() ?? "");
  if (!mayOpen(seat, "units") || (old && !seesUnit(seat, old)) || (!old && !may)) return <NotYours />;
  if (id !== "new" && !old) return <Page back="/manage" title="Not found" />;
  const usual = Math.min(...site.chargers.map((c) => c.price));
  const people = old ? site.people.filter((p) => p.unitId === old.id && seesPerson(site, seat, p)) : [];
  const offers = old ? site.offers.filter((o) => o.by === old.id || ("unit" in o.who && o.who.unit === old.id)) : [];

  const save = () => {
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!name.trim()) return say(`Name the ${names.one.toLowerCase()}`);
    if (!admin.trim() || !/^[6-9]\d{9}$/.test(digits)) return say("Who looks after it", "The admin's name and 10-digit mobile number. They sign in with it and see only this.");
    if (!chargers.length) return say("Give it a charger", "At least one.");
    const c = cap.trim() ? Number(cap) : null;
    if (c !== null && !(c > 0)) return say("Check the cap", "kWh a month, or empty for no cap.");
    m.saveUnit({ id: old?.id ?? `u${Date.now()}`, name: name.trim(), admin: { name: admin.trim(), phone: digits }, chargers, month: c, used: old?.used ?? 0 });
    goBack(router, "/manage");
  };

  return (
    <Page back="/manage" title={old ? old.name : `Add a ${names.one.toLowerCase()}`} foot={may ? <Button title={old ? "Save" : "Add"} onPress={save} /> : undefined}>
      {old?.month ? <Bar label="This month, all its people together" used={Math.round(old.used)} of={old.month} /> : null}

      {may ? (
        <>
          <View style={{ gap: space.m }}>
            <T s="footnote" c={color.text2}>
              Name, and who looks after it
            </T>
            <Field label={`Name of the ${names.one.toLowerCase()}`} placeholder={site.kind === "apartment" ? "Flat 3A" : site.kind === "hotel" ? "Room 108" : "Store name"} value={name} onChangeText={setName} maxLength={40} />
            <Field label="Admin's name" placeholder="Admin's name" value={admin} onChangeText={setAdmin} maxLength={40} />
            <Field label="Admin's mobile number" lead="+91" placeholder="Admin's mobile number" value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, ""))} keyboardType="phone-pad" maxLength={12} />
          </View>
          <View style={{ gap: space.s }}>
            <T s="footnote" c={color.text2}>
              Its chargers
            </T>
            <Chips>
              {site.chargers.map((c) => (
                <Chip key={c.id} title={c.name} on={chargers.includes(c.id)} onPress={() => setChargers((now) => (now.includes(c.id) ? now.filter((x) => x !== c.id) : [...now, c.id]))} />
              ))}
            </Chips>
          </View>
          <T s="footnote" c={color.text2} style={{ marginBottom: -space.m }}>
            kWh a month for all its people (empty: no cap)
          </T>
          <Field label="kWh a month for all its people" placeholder="kWh a month for all its people (empty: no cap)" value={cap} onChangeText={(v) => setCap(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6} />
          <T s="footnote" c={color.text3}>
            The admin signs in with their number and sees only this {names.one.toLowerCase()}: its chargers, its people and its offers. What its people use above the cap is stopped or paid by them, as the admin chooses.
          </T>
        </>
      ) : old ? (
        <Group>
          <Row title="Admin" value={old.admin.name} />
          <Row title="Chargers" value={String(old.chargers.length)} />
        </Group>
      ) : null}

      {people.length ? (
        <Group title={`Its people, ${people.length}`}>
          {people.map((p) => (
            <Row key={p.id} icon={UserRound} title={p.name} sub={`${phoneFor(p.phone, may)} · ${personText(p, usual)}`} onPress={() => router.push(`/manage/people/${p.id}`)} />
          ))}
        </Group>
      ) : null}

      {offers.length ? (
        <Group title="Its offers">
          {offers.map((o) => (
            <Row key={o.id} icon={BadgePercent} title={o.title} sub={offerText(o)} value={o.on ? undefined : "Off"} onPress={() => router.push(`/manage/offers/${o.id}`)} />
          ))}
        </Group>
      ) : null}

      {old && may ? (
        <Group>
          <Row
            icon={Trash2}
            tint={color.red}
            title={`Remove the ${names.one.toLowerCase()}`}
            onPress={() =>
              sure(`Remove ${old.name}?`, "Its admin loses access. Its people stay on your list, paused, so you can decide about each.", "Remove", () => {
                m.removeUnit(old.id);
                goBack(router, "/manage");
              })
            }
          />
        </Group>
      ) : null}
    </Page>
  );
}
