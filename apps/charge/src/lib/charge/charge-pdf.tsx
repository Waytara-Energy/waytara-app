import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { durationText } from "@/lib/ev";
import type { ChargeHistory } from "./driver";
import { phoneText } from "./phone";
import { billText, chargeBill, dateTimeText, gstText, methodText, paymentOf, paymentState, sellerText, SOURCE_TEXT, type HistCharge } from "@/components/charge/app/history-model";

// One charge as a PDF, in the receipt's green (phase 8) (the "Download PDF" on a charge): the charge, what it cost and the payment record with its references and refund.
// "Rs." and not the rupee sign: the PDF's base Helvetica font has no glyph for it.

const styles = StyleSheet.create({
  page: { padding: 40, paddingTop: 52, paddingBottom: 70, fontSize: 10, fontFamily: "Helvetica", color: "#18181B" },
  band: { position: "absolute", top: 0, left: 0, right: 0, height: 12, backgroundColor: "#059669" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 },
  logo: { width: 110, height: 23 },
  meta: { textAlign: "right", color: "#52525B", lineHeight: 1.5 },
  title: { fontSize: 18, fontWeight: 700, marginBottom: 2 },
  hero: { flexDirection: "row", gap: 10, marginBottom: 18 },
  tile: { flex: 1, backgroundColor: "#ECFDF5", borderRadius: 6, padding: 10 },
  tileValue: { fontSize: 16, fontWeight: 700, color: "#065F46" },
  tileLabel: { fontSize: 8, color: "#71717A", marginTop: 2 },
  box: { marginTop: 12, borderRadius: 6, border: "1 dashed #A7F3D0", padding: 12 },
  boxTitle: { fontSize: 8, fontWeight: 700, color: "#047857", marginBottom: 6, letterSpacing: 1 },
  row: { flexDirection: "row", paddingVertical: 2.5 },
  label: { color: "#71717A", width: 130 },
  value: { flex: 1 },
  footer: { position: "absolute", bottom: 30, left: 40, right: 40, fontSize: 7.5, color: "#A1A1AA", lineHeight: 1.5 },
});

const rs = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const kwh = (n: number | null) => (n === null ? "-" : `${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })} kWh`);

function Rows({ rows }: { rows: [string, string | null][] }) {
  return (
    <>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <View key={k} style={styles.row}>
            <Text style={styles.label}>{k}</Text>
            <Text style={styles.value}>{v}</Text>
          </View>
        ))}
    </>
  );
}

export async function chargePdf(c: HistCharge, h: ChargeHistory): Promise<Buffer> {
  const logo = await readFile(join(process.cwd(), "public", "images", "logo.png")).catch(() => null);
  const p = paymentOf(c, h.payments);
  const bill = chargeBill(c, h.payments);
  const cost =
    bill.kind === "statement" ? `${rs(bill.amount ?? 0)} (site statement)` : bill.kind === "test" ? "Test, nothing collected" : billText(bill, c, rs);
  const doc = (
    <Document title={`WayTara Charge ${c.id.slice(0, 8)}`} author="WayTara Energy">
      <Page size="A4" style={styles.page}>
        <View style={styles.band} fixed />
        <View style={styles.header}>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- a react-pdf Image, not an <img> */}
            {logo ? <Image src={logo} style={styles.logo} /> : <Text style={styles.title}>WayTara</Text>}
            <Text style={{ marginTop: 6, color: "#52525B" }}>WayTara Charge · EV charging record</Text>
          </View>
          <View style={styles.meta}>
            <Text>Charge {c.id.slice(0, 8).toUpperCase()}</Text>
            <Text>{dateTimeText(c.started_at)}</Text>
            <Text>{phoneText(h.phone)}</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.tile}>
            <Text style={styles.tileValue}>{kwh(c.kwh)}</Text>
            <Text style={styles.tileLabel}>Energy charged</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileValue}>{cost}</Text>
            <Text style={styles.tileLabel}>Cost</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileValue}>{c.ended_at ? durationText(Date.parse(c.ended_at) - Date.parse(c.started_at)) : "Charging"}</Text>
            <Text style={styles.tileLabel}>Time</Text>
          </View>
        </View>

        <View style={styles.box}>
          <Text style={styles.boxTitle}>CHARGE</Text>
          <Rows
            rows={[
              ["Charger", c.charger ?? "Charger"],
              ["Site", c.site],
              ["Started", dateTimeText(c.started_at)],
              ["Ended", c.ended_at ? dateTimeText(c.ended_at) : "Still charging"],
              ["Paid for by", SOURCE_TEXT[c.source] ?? c.source],
              ["Sold by", sellerText(c)],
              ["Before GST", c.gst_amount && c.amount_used !== null ? rs(c.amount_used - c.gst_amount) : null],
              ["GST", gstText(c, rs)],
              ["Cashback", c.cashback_amount ? rs(c.cashback_amount) : null],
              ["Stop reason", c.stop_reason],
              ["Charge ID", c.id],
            ]}
          />
        </View>

        {p ? (
          <View style={styles.box}>
            <Text style={styles.boxTitle}>PAYMENT</Text>
            <Rows
              rows={[
                ["Order", p.order_id],
                ["State", paymentState(p)],
                ["Paid", p.paid_at ? `${rs(p.amount)} on ${dateTimeText(p.paid_at)}` : null],
                ["Method", methodText(p)],
                ["Payment reference", p.cf_payment_id],
                ["Bank reference", p.bank_reference],
                ["Bought", p.kwh_bought !== null && p.price_per_kwh !== null ? `${kwh(p.kwh_bought)} at ${rs(p.price_per_kwh)} per kWh` : null],
                ["Charged", p.kwh_delivered !== null && p.amount_used !== null ? `${kwh(p.kwh_delivered)} = ${rs(p.amount_used)}` : null],
                ["Refund", p.refund_amount !== null && p.refund_amount > 0 ? `${rs(p.refund_amount)}${p.refund_at ? ` on ${dateTimeText(p.refund_at)}` : ""}` : null],
                ["Refund reference", p.refund_arn ?? p.refund_id],
                ["Reached your bank", p.refund_done_at ? dateTimeText(p.refund_done_at) : null],
                ["Test", p.is_test ? "Yes, nothing was collected" : null],
              ]}
            />
          </View>
        ) : null}

        <Text style={styles.footer} fixed>
          WayTara Energy · charge.waytaraenergy.com · This is a record of an EV charge, not a tax invoice. Amounts paid through WayTara Charge are
          collected by WayTara Energy on behalf of the site.
        </Text>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
