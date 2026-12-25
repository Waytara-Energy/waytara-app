import * as React from "react";
import { View } from "react-native";
import { usePreventRemove, useRouter } from "expo-router";
import { Store } from "lucide-react-native";
import type { Facility } from "@/data/chargers";
import { can, NO_INFO, type SiteInfo } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Button, Press } from "@/ui/buttons";
import { ask } from "@/ui/dialog";
import { FACILITY } from "@/ui/facility";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/haptics";
import { Empty, Group, Page, Row } from "@/ui/page";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { TimeStep } from "@/ui/time-step";
import { color, radius, space } from "@/ui/tokens";

const MOST = 5;

/** What drivers see about the site: a notice, the way in, up to 5 amenities and the opening hours. The owner or manager writes it. */
export default function SiteDetails() {
  const router = useRouter();
  const m = useManage();
  const { site, seat } = m;
  const old = site.info ?? NO_INFO;
  const [notice, setNotice] = React.useState(old.notice ?? "");
  const [note, setNote] = React.useState(old.note ?? "");
  const [fac, setFac] = React.useState<string[]>(old.facilities.slice(0, MOST));
  const [hours, setHours] = React.useState<[number, number] | null>(old.hours);
  const [weekend, setWeekend] = React.useState<[number, number] | null>(old.weekend);
  // registered for GST: prices are before GST and 18 % is added; not registered: one final price, no GST
  const wasRegistered = (site.gstRate ?? 18) > 0;
  const [registered, setRegistered] = React.useState(wasRegistered);
  const [gstin, setGstin] = React.useState(site.gst ?? "");
  const [busy, setBusy] = React.useState(false);
  // leaving with changes that are not saved asks first (the back button, the phone's back, a swipe)
  const [leaving, setLeaving] = React.useState(false);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const gstChanged = registered !== wasRegistered || (registered && gstin.trim().toUpperCase() !== (site.gst ?? ""));
  const changed =
    gstChanged ||
    notice !== (old.notice ?? "") || note !== (old.note ?? "") || !same(fac, old.facilities.slice(0, MOST)) || !same(hours, old.hours) || !same(weekend, old.weekend);
  usePreventRemove(changed && !leaving, ({ repeat }) =>
    ask({
      title: "Discard your changes?",
      text: "What you changed here is not saved yet.",
      tone: "warn",
      ways: [
        { text: "Keep editing", kind: "cancel" },
        {
          text: "Discard",
          kind: "danger",
          run: () => {
            setLeaving(true);
            setTimeout(repeat, 30);
          },
        },
      ],
    }),
  );
  if (!can(seat, "price"))
    return (
      <Page back="/manage" title="Site details">
        <Empty icon={Store} title="For the owner or manager" text="The site's owner or manager changes these." />
      </Page>
    );
  const pick = (f: string) => {
    haptic.pick();
    if (fac.includes(f)) return setFac(fac.filter((x) => x !== f));
    if (fac.length >= MOST) return say(`Up to ${MOST} amenities`, "Take one off first. Drivers see the 5 that matter most.");
    setFac([...fac, f]);
  };
  const save = async () => {
    const info: SiteInfo = { notice: notice.trim() || null, note: note.trim() || null, facilities: fac, hours, weekend: hours ? weekend : null };
    if (registered && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin.trim().toUpperCase())) return say("Check the GST number", "15 letters and digits, like 33AAAAA0000A1Z5.");
    setBusy(true);
    const wrong = (gstChanged ? await m.saveSiteGst(registered ? gstin.trim().toUpperCase() : null) : null) ?? (await m.saveSiteInfo(info));
    setBusy(false);
    if (wrong) return say("Not saved", wrong);
    haptic.good();
    setLeaving(true);
    setTimeout(() => goBack(router, "/manage"), 30);
  };
  return (
    <Page back="/manage" title="Site details" foot={<Button title={busy ? "Saving" : "Save"} disabled={busy} onPress={() => void save()} />}>
      <T s="subhead" c={color.text2} style={{ marginHorizontal: space.l }}>
        Drivers see this on {site.name}'s page in the app.
      </T>

      <Group title="Notice" note="Something drivers should know before they come. Shown in yellow on the map card.">
        <View style={{ padding: space.l }}>
          <Field label="Notice" placeholder="e.g. Visitors parking, gate 2" value={notice} onChangeText={setNotice} maxLength={140} multiline />
        </View>
      </Group>

      <Group title="Way in" note="How to find the chargers once at the site.">
        <View style={{ padding: space.l }}>
          <Field label="Way in" placeholder="e.g. Basement B2, follow the green signs" value={note} onChangeText={setNote} maxLength={200} multiline />
        </View>
      </Group>

      <Group title={`Amenities · ${fac.length} of ${MOST}`} note="What drivers can use while their car charges.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s, padding: space.l }}>
          {(Object.keys(FACILITY) as Facility[]).map((f) => {
            const [Icon, name] = FACILITY[f];
            const on = fac.includes(f);
            return (
              <Press key={f} label={name} selected={on} onPress={() => pick(f)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: on ? color.greenText : color.line, backgroundColor: on ? color.greenFill : color.fill }}>
                  <Icon size={16} color={on ? color.greenText : color.text} />
                  <T s="footnote" c={on ? color.greenText : color.text}>
                    {name}
                  </T>
                </View>
              </Press>
            );
          })}
        </View>
      </Group>

      <Group title="GST" note={registered ? "Your prices are before GST. Drivers see \"+ GST\" and pay CGST 9% and SGST 9% on top; the receipt is a tax invoice with your GST number." : "Your price is the final price. No GST is shown or collected, and the receipt says you are not registered for GST."}>
        <Row title="Registered for GST" toggle={registered} onToggle={setRegistered} />
        {registered ? (
          <View style={{ padding: space.l }}>
            <Field label="GST number" placeholder="e.g. 33AAAAA0000A1Z5" value={gstin} onChangeText={(t) => setGstin(t.toUpperCase())} maxLength={15} autoCapitalize="characters" autoCorrect={false} />
          </View>
        ) : null}
      </Group>

      <Group title="Opening hours">
        <Row title="Open all day" sub="24 hours, every day" toggle={!hours} onToggle={(on) => setHours(on ? null : [480, 1320])} />
        {hours ? (
          <>
            <View style={{ flexDirection: "row", gap: space.m, padding: space.l }}>
              <TimeStep label={weekend ? "Mon to Fri, opens" : "Opens"} value={hours[0]} onChange={(v) => setHours([v, hours[1]])} />
              <TimeStep label="Closes" value={hours[1]} end onChange={(v) => setHours([hours[0], v])} />
            </View>
            <Row title="Different on Sat and Sun" toggle={!!weekend} onToggle={(on) => setWeekend(on ? [hours[0], hours[1]] : null)} />
            {weekend ? (
              <View style={{ flexDirection: "row", gap: space.m, padding: space.l }}>
                <TimeStep label="Sat and Sun, opens" value={weekend[0]} onChange={(v) => setWeekend([v, weekend[1]])} />
                <TimeStep label="Closes" value={weekend[1]} end onChange={(v) => setWeekend([weekend[0], v])} />
              </View>
            ) : null}
          </>
        ) : null}
      </Group>
    </Page>
  );
}
