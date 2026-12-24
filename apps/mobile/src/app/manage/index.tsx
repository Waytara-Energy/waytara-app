import { SERVER } from "@/data/live/on";
import { ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle, ArrowLeftRight, BadgePercent, Building2, CalendarClock, IndianRupee, ListChecks, Star, Store, UserCog, UsersRound, WifiOff } from "lucide-react-native";
import { can, chargersOf, mayOpen, offersOf, peopleOf, ROLES, sessionNow, UNIT_NAME, unitOf, unitsOf } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { rupees } from "@/data/money";
import { Circle } from "@/ui/buttons";
import { Logo } from "@/ui/header";
import { Card, ChargerRow, Heading, Stat, TINT } from "@/ui/manage-parts";
import { useNow } from "@/ui/now";
import { Group, Row } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, margin, pad, space, widest } from "@/ui/tokens";

/** The management mode's home: one site, its chargers live, today's money and what needs a look. */
export default function ManageHome() {
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const m = useManage();
  const { site, seat } = m;
  const now = useNow(5000);
  const chargers = chargersOf(site, seat);
  const unit = seat.role === "unit" ? unitOf(site, seat.unitId) : null;
  const count = (s: string) => chargers.filter((c) => c.status === s).length;
  const live = chargers.reduce((a, c) => (c.session ? a + sessionNow(c.session, c.price, now).kwh : a), 0);
  const kwh = chargers.reduce((a, c) => a + c.today.kwh, 0) + live;
  const money = chargers.reduce((a, c) => a + c.today.money, 0);
  const charges = chargers.reduce((a, c) => a + c.today.charges + (c.session ? 1 : 0), 0);
  const chargesText = `${charges} ${charges === 1 ? "charge" : "charges"}`;
  const problems = chargers.filter((c) => c.status === "fault" || c.status === "offline");
  const asks = can(seat, "people") ? peopleOf(site, seat).filter((p) => p.asks) : [];
  const soon = site.bookings.filter((b) => b.state === "coming" && chargers.some((c) => c.id === b.charger));
  const offers = offersOf(site, seat).filter((o) => o.on);
  const names = UNIT_NAME[site.kind];
  const open = (path: string) => router.push(path as never);

  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: Math.max(inset.top, margin) }}>
      <View style={{ width: "100%", maxWidth: widest.page, alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: margin, minHeight: 48 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
          <Logo />
          <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: color.green }}>
            <T s="caption" c={color.onGreen}>Manage</T>
          </View>
        </View>
        <Circle icon={ArrowLeftRight} label="Switch site, role or to charging" onPress={() => open("/manage/switch")} />
      </View>

      <ScrollView indicatorStyle="white" style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: widest.page, alignSelf: "center", padding: margin, paddingBottom: Math.max(inset.bottom, margin) + space.l, gap: pad }}>
        <View style={{ gap: space.xs, marginHorizontal: space.xs }}>
          <T s="title2" numberOfLines={2}>
            {unit ? unit.name : site.name}
          </T>
          <T s="subhead" c={color.text2}>
            {unit ? `${names.one} at ${site.name}` : site.area} · {ROLES[seat.role].title}
          </T>
        </View>

        {m.sites.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
            {m.sites.map((s) => (
              <Chip key={s.id} title={s.name} on={s.id === site.id} onPress={() => m.pickSite(s.id)} />
            ))}
          </ScrollView>
        ) : null}

        <Card>
          <T s="subhead" c={color.text2} center>
            Today{seat.role === "unit" || !can(seat, "money") ? ", energy given" : ", collected"}
          </T>
          <T s="hero" center numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ["tabular-nums"] }}>
            {seat.role === "unit" || !can(seat, "money") ? `${kwh.toFixed(1)} kWh` : rupees(money)}
          </T>
          <T s="subhead" c={color.text2} center>
            {seat.role === "unit" || !can(seat, "money") ? chargesText : `${kwh.toFixed(1)} kWh · ${chargesText}`}
          </T>
          <View style={{ flexDirection: "row", gap: space.s, marginTop: pad }}>
            <Stat value={String(count("charging"))} label="Charging" tint={TINT.blue} />
            <Stat value={String(count("free"))} label="Free" tint={TINT.green} />
            <Stat value={String(count("booked"))} label="Booked" tint={TINT.amber} />
            <Stat value={String(problems.length + count("maintenance"))} label="Off" tint={problems.length ? TINT.red : color.text} />
          </View>
        </Card>

        {problems.length || asks.length ? (
          <Group title="Needs a look">
            {problems.map((c) => (
              <Row key={c.id} icon={c.status === "fault" ? AlertTriangle : WifiOff} tint={c.status === "fault" ? color.red : undefined} title={`${c.name}: ${c.status === "fault" ? "fault" : "offline"}`} sub={c.note} onPress={() => open(`/manage/charger/${c.id}`)} />
            ))}
            {asks.map((p) => (
              <Row key={p.id} icon={ListChecks} title={`${p.name} asks for ${p.asks} kWh more`} sub="Their limit for today is used" onPress={() => open(`/manage/people/${p.id}`)} />
            ))}
          </Group>
        ) : null}

        <Heading title="Chargers" note={`${chargers.length}`} />
        <View style={{ borderRadius: pad, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>
          {chargers.map((c, i) => (
            <View key={c.id}>
              {i ? <View style={{ height: 1, marginLeft: space.l, backgroundColor: color.line }} /> : null}
              <ChargerRow c={c} onPress={() => open(`/manage/charger/${c.id}`)} />
            </View>
          ))}
        </View>

        <Group title="Manage">
          <Row icon={UsersRound} title={seat.role === "unit" ? "Our people" : "Who may charge"} sub={`${peopleOf(site, seat).length} numbers on the list`} onPress={() => open("/manage/people")} />
          {mayOpen(seat, "units") && unitsOf(site, seat).length ? <Row icon={Building2} title={names.many} sub={`${unitsOf(site, seat).length} with their own chargers and people`} onPress={() => open("/manage/units")} /> : null}
          {can(seat, "price") && seat.role !== "unit" ? <Row icon={Store} title="Site details" sub="Notice, way in, amenities and opening hours" onPress={() => open("/manage/site")} /> : null}
          {can(seat, "offers") || offers.length ? <Row icon={BadgePercent} title="Offers and discounts" sub={offers.length ? `${offers.length} running` : "None running"} onPress={() => open("/manage/offers")} /> : null}
          {chargers.some((c) => c.booking) || soon.length ? <Row icon={CalendarClock} title="Bookings" sub={soon.length ? `${soon.length} coming` : "None coming"} onPress={() => open("/manage/bookings")} /> : null}
          {mayOpen(seat, "money") ? <Row icon={IndianRupee} title={seat.role === "unit" ? "Our use and bill" : "Payments and payouts"} sub={seat.role === "unit" ? "This month" : `Next payout ${rupees(site.payouts[0]?.amount ?? 0)}`} onPress={() => open("/manage/money")} /> : null}
          {mayOpen(seat, "ratings") ? <Row icon={Star} title="Ratings and reports" sub={site.reports.some((r) => r.state === "open") ? "A report is open" : `${site.reviews.length} ratings`} onPress={() => open("/manage/ratings")} /> : null}
          {mayOpen(seat, "team") ? <Row icon={UserCog} title="Team" sub={`${site.team.length} people`} onPress={() => open("/manage/team")} /> : null}
        </Group>

        {SERVER ? null : (
          <T s="footnote" c={color.text3} center>
            Design with made-up data. Nothing here is real or saved.
          </T>
        )}
      </ScrollView>
    </View>
  );
}
