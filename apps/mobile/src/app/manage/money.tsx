import { View } from "react-native";
import { ArrowDownLeft, Landmark, ReceiptText, Undo2 } from "lucide-react-native";
import { mayOpen, unitOf } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { rupees } from "@/data/money";
import { Bar } from "@/ui/parts";
import { Card, NotYours, when } from "@/ui/manage-parts";
import { Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

/** The site's money: what came in, what Cashfree took, what goes to the bank. A unit admin sees the unit's use and its monthly bill instead. */
export default function Money() {
  const { site, seat } = useManage();
  if (!mayOpen(seat, "money")) return <NotYours />;
  if (seat.role === "unit") {
    const u = unitOf(site, seat.unitId)!;
    const people = site.people.filter((p) => p.unitId === u.id);
    const billed = people.reduce((a, p) => (p.billing.kind === "bill" ? a + p.used.month * p.billing.price : a), 0);
    const offers = site.offers.filter((o) => o.by === u.id);
    return (
      <Page back="/manage" title="Our use and bill">
        <Card>
          <T s="subhead" c={color.text2} center>
            This month
          </T>
          <T s="hero" center style={{ fontVariant: ["tabular-nums"] }}>
            {Math.round(u.used)} kWh
          </T>
          <T s="subhead" c={color.text2} center>
            {billed ? `${rupees(Math.round(billed))} on the monthly bill so far` : offers.length ? "Your offers' cost comes on the month's bill" : "Nothing to pay so far"}
          </T>
          {u.month ? (
            <View style={{ marginTop: pad }}>
              <Bar label="Your monthly cap" used={Math.round(u.used)} of={u.month} />
            </View>
          ) : null}
        </Card>
        <Group title="By person">
          {people.map((p) => (
            <Row key={p.id} title={p.name} sub={p.label} value={`${p.used.month.toFixed(1)} kWh`} />
          ))}
        </Group>
        {offers.length ? (
          <Group title="Your offers" note={`What they cost is added to ${site.name}'s monthly bill to you.`}>
            {offers.map((o) => (
              <Row key={o.id} title={o.title} value={`${o.used} used`} />
            ))}
          </Group>
        ) : null}
        <T s="footnote" c={color.text3}>
          {site.name} bills you once a month. Ask them if something looks wrong.
        </T>
      </Page>
    );
  }
  const next = site.payouts.find((p) => p.state === "next");
  const paid = site.payouts.filter((p) => p.state === "paid");
  const net = site.month.money - site.month.fee;
  return (
    <Page back="/manage" title="Payments and payouts">
      <Card>
        <T s="subhead" c={color.text2} center>
          This month, collected
        </T>
        <T s="hero" center numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ["tabular-nums"] }}>
          {rupees(site.month.money)}
        </T>
        <T s="subhead" c={color.text2} center>
          {site.month.kwh.toFixed(0)} kWh · {site.month.charges} charges
        </T>
        {next ? (
          <View style={{ marginTop: pad, padding: space.l, borderRadius: 16, backgroundColor: color.fill }}>
            <T s="footnote" c={color.text2}>
              Next payout to your bank
            </T>
            <T s="title3" c={color.greenText}>
              {rupees(next.amount)}
            </T>
            <T s="footnote" c={color.text2}>
              {when(next.at)}, by Cashfree
            </T>
          </View>
        ) : null}
      </Card>

      <Group title="This month" note={`Drivers paid ${rupees(site.month.money + site.month.refunds)}; what they did not use went back to them. WayTara's fee is 0 % for now.${site.gst ? ` Receipts carry your GST number ${site.gst}.` : ""}`}>
        <Row icon={ArrowDownLeft} title="Charges" value={rupees(site.month.money)} />
        <Row icon={Undo2} title="Given back to drivers" sub="Paid more than they used" value={rupees(site.month.refunds)} />
        <Row icon={ReceiptText} title="Cashfree's fee" value={`− ${rupees(site.month.fee)}`} />
        <Row icon={ReceiptText} title="WayTara's fee" value="₹0" />
        <Row icon={Landmark} title="To your bank" value={rupees(net)} valueTint={color.greenText} />
      </Group>

      <Group title="Payouts">
        {paid.map((p) => (
          <Row key={p.id} icon={Landmark} title={rupees(p.amount)} sub={when(p.at)} value="Paid" valueTint={color.greenText} />
        ))}
      </Group>

      <Group title="Latest payments">
        {site.payments.map((p) => (
          <Row key={p.id} title={`${p.who} · ${site.chargers.find((c) => c.id === p.charger)?.name ?? ""}`} sub={`${when(p.at)} · ${p.kwh} kWh · ${p.by}${p.refund ? ` · ${rupees(p.refund)} back` : ""}`} value={rupees(p.amount - p.refund)} />
        ))}
      </Group>
    </Page>
  );
}
