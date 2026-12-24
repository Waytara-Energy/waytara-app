import { SERVER } from "@/data/live/on";
import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Building2, CalendarClock, Clock, Globe, IndianRupee, Power, RotateCcw, Wifi, Wrench, Zap } from "lucide-react-native";
import { bandWhen, can, hoursText, phoneFor, sessionNow } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { rupees } from "@/data/money";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Card, Stat, StatusPill, statusTint, TINT, when } from "@/ui/manage-parts";
import { useNow } from "@/ui/now";
import { Empty, Group, Page, Row } from "@/ui/page";
import { say, sure } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** One charger: what it does now, start and stop, and its settings for those who may change them. */
export default function ChargerPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const m = useManage();
  const [checking, setChecking] = React.useState(false);
  const { site, seat } = m;
  const c = m.charger(id);
  const now = useNow(2000);
  const [price, setPrice] = React.useState<string | null>(null);
  if (!c || (seat.chargers && !seat.chargers.includes(c.id)))
    return (
      <Page back="/manage" title="Charger">
        <Empty icon={Zap} title="Not one of yours" text="This charger was not given to you." />
      </Page>
    );
  const operate = can(seat, "operate");
  const setting = can(seat, "price");
  const live = c.session ? sessionNow(c.session, c.price, now) : null;
  const fullPhone = seat.role === "owner" || seat.role === "manager";
  const units = site.units.filter((u) => u.chargers.includes(c.id));
  const paid = site.payments.filter((p) => p.charger === c.id);
  const savePrice = () => {
    const n = Number((price ?? "").replace(",", "."));
    if (!(n > 0 && n <= 100)) return say("Check the price", "Between ₹1 and ₹100 per kWh.");
    m.setCharger(c.id, { price: Math.round(n * 100) / 100 });
    setPrice(null);
  };

  return (
    <Page back="/manage" title={c.name} right={<StatusPill status={c.status} />}>
      <Card>
        {live && c.session ? (
          <>
            <T s="subhead" c={TINT.blue} center>
              Charging{c.session.staff ? ", started by your team" : ""}
            </T>
            <T s="hero" center style={{ fontVariant: ["tabular-nums"] }}>
              {live.kwh.toFixed(1)} kWh
            </T>
            <T s="subhead" c={color.text2} center>
              {c.session.who} · {c.session.car}
            </T>
            <View style={{ flexDirection: "row", gap: space.s, marginTop: space.xl }}>
              <Stat value={`${c.session.kw} kW`} label="Power" />
              <Stat value={`${live.minutes} min`} label="Time" />
              <Stat value={c.session.by === "Free" ? "Free" : rupees(live.cost)} label={c.session.by} />
            </View>
            {fullPhone && /\d{5}$/.test(c.session.phone) ? (
              <T s="footnote" c={color.text3} center style={{ marginTop: space.m }}>
                {phoneFor(c.session.phone, true)}
              </T>
            ) : null}
            {operate ? (
              <Button
                title="Stop this charge"
                danger
                style={{ marginTop: space.xl }}
                onPress={() => sure("Stop this charge?", `${c.session!.who} is charging. They are told, and pay only for what they got.`, "Stop", () => m.stop(c.id))}
              />
            ) : null}
          </>
        ) : (
          <>
            <T s="title2" c={statusTint(c.status)} center>
              {c.status === "free" ? "Free, waiting for a car" : c.status === "fault" ? "Fault" : c.status === "offline" ? "Offline" : c.status === "booked" ? "Booked" : "Off for maintenance"}
            </T>
            <T s="subhead" c={color.text2} center style={{ marginTop: space.xs }}>
              {c.note ?? `${c.kw} kW · ${c.plug} · ₹${c.price}/kWh`}
            </T>
            {operate && (c.status === "free" || c.status === "booked") ? (
              <Button title="Start a charge" icon={Power} style={{ marginTop: space.xl }} onPress={() => sure("Start a charge?", "For the car that is plugged in now. It is free and shows as started by your team.", "Start", () => m.start(c.id, "Started by your team"))} />
            ) : null}
            {operate && (c.status === "fault" || c.status === "offline") ? (
              <Button title="Restart the charger" icon={RotateCcw} quiet style={{ marginTop: space.xl }} onPress={() => (SERVER ? m.restart(c.id) : say("Restart sent", "Design only. The real charger restarts in about a minute; WayTara is told if it stays off."))} />
            ) : null}
          </>
        )}
      </Card>
      <Button title={checking ? "Checking the charger…" : "Check connection"} icon={Wifi} quiet disabled={checking} style={{ marginTop: space.m }} onPress={() => {
        setChecking(true);
        void m.check(c.id).finally(() => setChecking(false));
      }} />

      <Group title="Today">
        <Row icon={Zap} title="Energy" value={`${(c.today.kwh + (live?.kwh ?? 0)).toFixed(1)} kWh`} />
        {can(seat, "money") ? <Row icon={IndianRupee} title="Collected" value={rupees(c.today.money)} /> : null}
        <Row icon={CalendarClock} title="Charges" value={String(c.today.charges + (live ? 1 : 0))} />
      </Group>

      <Group title="Settings" note={setting ? "Going public: WayTara checks the site's papers first, then drivers find it on the map." : operate ? "Prices and opening hours are changed by the site's owner or manager." : "You can see these, not change them."}>
        {operate ? (
          <Row icon={Wrench} title="Off for maintenance" sub="Nobody can start a charge" toggle={c.status === "maintenance"}
            onToggle={(on) => {
              const off = () => m.setCharger(c.id, { status: on ? "maintenance" : "free", note: on ? "Turned off for maintenance" : undefined, session: undefined });
              if (on && c.session) sure("A car is charging", `Turning the charger off ends ${c.session.who}'s charge. They are told, and pay only for what they got.`, "Turn off", () => {
                m.stop(c.id);
                off();
              });
              else off();
            }}
          />
        ) : null}
        {setting && price !== null ? (
          <View style={{ padding: space.l, gap: space.m }}>
            <Field label="Price per kWh" lead="₹" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.,]/g, ""))} keyboardType="decimal-pad" maxLength={6} autoFocus onSubmitEditing={savePrice} />
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Button title="Cancel" quiet onPress={() => setPrice(null)} style={{ flex: 1 }} />
              <Button title="Save" onPress={savePrice} style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <Row icon={IndianRupee} title="Price" sub="Before GST: 9% CGST and 9% SGST are added on top" value={`₹${c.price}/kWh`} onPress={setting ? () => setPrice(String(c.price)) : undefined} />
        )}
        <Row
          icon={Clock}
          title="Peak and off-peak prices"
          sub={c.bands?.length ? c.bands.map((b) => `${bandWhen(b)}: ₹${b.price}`).join("\n") : setting ? "Higher or lower prices at some hours" : "The usual price all day"}
          onPress={setting ? () => router.push(`/manage/prices/${c.id}`) : undefined}
        />
        {setting ? <Row icon={CalendarClock} title="Drivers may book it" toggle={c.booking} onToggle={(on) => m.setCharger(c.id, { booking: on })} /> : <Row icon={CalendarClock} title="Booking" value={c.booking ? "On" : "Off"} />}
        {setting ? <Row icon={Globe} title="Public, on the map" toggle={c.public} onToggle={(on) => (on && !SERVER ? say("WayTara checks first", "Design only. In the real app the request goes to WayTara with the site's papers.") : m.setCharger(c.id, { public: on }))} /> : <Row icon={Globe} title="On the map" value={c.public ? "Public" : "Private"} />}
        <Row icon={Clock} title="Open" value={hoursText(c.hours, "Always")} />
      </Group>

      {units.length && seat.role !== "unit" ? (
        <Group title="Given to">
          {units.map((u) => (
            <Row key={u.id} icon={Building2} title={u.name} sub={`${u.admin.name} looks after it`} />
          ))}
        </Group>
      ) : null}

      {can(seat, "money") && paid.length ? (
        <Group title="Last payments here">
          {paid.map((p) => (
            <Row key={p.id} title={p.who} sub={`${when(p.at)} · ${p.kwh} kWh · ${p.by}`} value={rupees(p.amount - p.refund)} />
          ))}
        </Group>
      ) : null}
    </Page>
  );
}
