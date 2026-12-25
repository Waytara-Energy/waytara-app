import { ActivityIndicator, Image, Linking, View } from "react-native";
import { ArrowLeft, CreditCard, QrCode, Users, Wallet, type LucideIcon } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { Badge, Chip, Tick } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { gstPct, rupees, taxOf } from "@/data/money";
import type { Charger } from "@/data/chargers";
import { LIVE } from "@/data/live/on";
import { PAY_NAME, type PayKey, type PayView } from "@/data/store";
import { TEST } from "./amount";

/** A computer has no UPI app: the code on its screen is scanned with the phone. */
const COMPUTER = LIVE && !/Android|iPhone|iPad/i.test(navigator.userAgent);
/** What is chosen until the driver chooses. */
export const FIRST: PayKey = COMPUTER ? "upi" : "gpay";

// Letters stand in for the apps' own logos until the payment company's kit brings them.
const UPI: { key: PayKey; short?: string; mark: string; bg: string; ink: string }[] = [
  { key: "gpay", short: "GPay", mark: "G", bg: "#FFFFFF", ink: "#1A73E8" },
  { key: "phonepe", mark: "Pe", bg: "#5F259F", ink: "#FFFFFF" },
  { key: "paytm", mark: "P", bg: "#00719C", ink: "#FFFFFF" },
  { key: "bhim", mark: "B", bg: "#B4530A", ink: "#FFFFFF" },
];

/** The UPI apps next to each other, one chosen. */
export function UpiApps({ by, onPick }: { by: PayKey; onPick: (k: PayKey) => void }) {
  const short = useShort();
  return (
    <View style={{ flexDirection: "row", gap: space.s }}>
      {UPI.map((u) => {
        const on = by === u.key;
        return (
          <Press key={u.key} label={PAY_NAME[u.key]} selected={on} buzz={false} 
            onPress={() => {
              haptic.pick();
              onPick(u.key);
            }} style={{ flex: 1 }}>
            <View style={{ alignItems: "center", gap: short ? 4 : space.s, paddingVertical: short ? space.s : space.m, borderRadius: radius.inner, borderCurve: "continuous", borderWidth: 1.5, borderColor: on ? color.greenText : "transparent", backgroundColor: color.fill }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: u.bg }}>
                <T s="headline" c={u.ink} maxFontSizeMultiplier={1}>
                  {u.mark}
                </T>
              </View>
              <T s="caption" numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 11 }}>
                {u.short ?? PAY_NAME[u.key]}
              </T>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

/** What the payment is for. */
export interface Bill {
  c: Charger;
  kwh: number;
}

/** The bill before paying: the energy at the price before tax, the discount, then CGST and SGST on top. */
function Summary({ bill, amount }: { bill: Bill; amount: number }) {
  const { c, kwh } = bill;
  const short = useShort();
  const pct = gstPct(c.gst);
  const tax = taxOf(amount, pct);
  const full = c.was ? Math.round(kwh * c.was * 100) / 100 : tax.base;
  const line = (k: string, v: string, tint?: string) => (
    <View key={k} accessible style={{ flexDirection: "row", justifyContent: "space-between", gap: space.m }}>
      <T s="footnote" c={color.text2} style={{ flexShrink: 1 }}>
        {k}
      </T>
      <T s="footnote" c={tint} style={{ fontVariant: ["tabular-nums"] }}>
        {v}
      </T>
    </View>
  );
  return (
    <View style={{ marginTop: short ? space.s : space.l, paddingHorizontal: space.l, paddingVertical: short ? space.s : space.l, gap: short ? 2 : 6, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.fill }}>
      {line(`${kwh.toFixed(2)} kWh at ${rupees(c.was ?? c.price)}/kWh`, rupees(full))}
      {c.was ? line("Discount of this site", `-${rupees(Math.round((full - tax.base) * 100) / 100)}`, color.greenText) : null}
      {pct ? line(`CGST ${tax.half}%`, rupees(tax.cgst)) : null}
      {pct ? line(`SGST ${tax.half}%`, rupees(tax.sgst)) : null}
      <View style={{ height: 1, marginVertical: 4, backgroundColor: color.line }} />
      <View accessible style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
          Set aside from your wallet
        </T>
        <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
          {rupees(amount)}
        </T>
      </View>
    </View>
  );
}

/** How to pay. A charge (`balance` given): only from the wallet, or the family owner's wallet; "Add money" when it is short.
 * Adding money to the wallet (no `balance`): a UPI app, or a card. */
export function PayStep({ amount, balance, can = balance, family, noUpi, test, by, setBy, failed, note, bill, onAdd, onBack, onPay }: { /** the wallet of the family owner, and how much of it may be used */ family?: { name: string; can: number }; /** only a wallet works here */ noUpi?: boolean; test?: boolean; amount: number; bill?: Bill; /** adds money to the wallet */ onAdd?: () => void; balance?: number; can?: number; by: PayKey; setBy: (k: PayKey) => void; /** what went wrong */ failed?: string; note: string; onBack: () => void; onPay: () => void }) {
  const short = useShort();
  const charge = balance !== undefined;
  const enough = can !== undefined && can >= amount;
  const familyOk = !!family && family.can >= amount;
  const pick = (k: PayKey) => {
    haptic.pick();
    setBy(k);
  };
  // a charge with neither wallet enough: the button adds money first
  const short_of = charge && !(by === "family" ? familyOk : enough);
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back to the amount" onPress={onBack} inCard />
        <T s="title2" style={{ flex: 1 }}>
          {charge ? "Pay" : "Add"} {rupees(amount)}
        </T>
      </View>
      {failed ? (
        <View accessibilityLiveRegion="assertive" style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: color.redFill }}>
          <T s="subhead" c={color.red}>
            {failed}
          </T>
        </View>
      ) : null}
      {bill ? <Summary bill={bill} amount={amount} /> : null}
      <View accessibilityRole="radiogroup" style={{ marginTop: short ? space.s : space.m }}>
        {charge ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
            <View style={{ flex: 1 }}>
              <Way icon={Wallet} title="Wallet" sub={balance < 0 ? `${rupees(-balance)} is due` : enough ? `${rupees(can ?? balance)} you can use` : `${rupees(can ?? balance)}: ${rupees(Math.round((amount - (can ?? 0)) * 100) / 100)} short`} on={by === "wallet"} disabled={!enough} onPress={() => pick("wallet")} />
            </View>
            {!enough && onAdd ? (
              <Press label="Add money to the wallet" onPress={onAdd}>
                <View style={{ height: size.tap, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: space.m, borderRadius: size.tap / 2, backgroundColor: color.greenFill }}>
                  <T s="footnote" numberOfLines={1} c={color.greenText} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                    Add money
                  </T>
                </View>
              </Press>
            ) : null}
          </View>
        ) : null}
        {charge && family ? <Way icon={Users} title={`Wallet of ${family.name}`} sub={familyOk ? undefined : `${rupees(family.can)} at most for you`} on={by === "family"} disabled={!familyOk} onPress={() => pick("family")} /> : null}
        {charge || noUpi ? null : COMPUTER ? (
          <Way icon={QrCode} title="UPI" sub="Scan a code with any UPI app" on={by === "upi"} onPress={() => pick("upi")} />
        ) : (
          <>
            <T s="footnote" c={color.text2} style={{ marginTop: short ? 4 : space.m, marginBottom: short ? 4 : space.s }}>
              UPI apps
            </T>
            <UpiApps by={by} onPick={setBy} />
            <View style={{ height: space.s }} />
          </>
        )}
        {charge || noUpi ? null : <Way icon={CreditCard} title="Card or net banking" on={by === "card"} onPress={() => pick("card")} />}
      </View>
      {failed ? null : (
        <T s="footnote" c={color.text2} style={{ marginTop: short ? 4 : space.m }}>
          {test ? `${TEST} ` : ""}
          {by === "family" ? "Only what you charge is taken from their wallet." : charge ? "Only what you charge is taken. The rest stays in your wallet." : note}
        </T>
      )}
      {short_of && onAdd ? (
        <Button title="Add money to the wallet" onPress={onAdd} style={{ marginTop: short ? space.m : space.xl, marginHorizontal: space.l - pad }} />
      ) : (
        <Button disabled={short_of || (!charge && !!noUpi)} title={by === "card" ? `Pay ${rupees(amount)} by card` : charge ? `Pay ${rupees(amount)} from the wallet` : `Pay with ${PAY_NAME[by]}`} onPress={onPay} style={{ marginTop: short ? space.m : space.xl, marginHorizontal: space.l - pad }} />
      )}
    </View>
  );
}

function Way({ icon, title, sub, on, disabled, onPress }: { icon: LucideIcon; title: string; sub?: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Press label={sub ? `${title}, ${sub}` : title} selected={on} disabled={disabled} buzz={false} onPress={onPress}>
      <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Badge icon={icon} ink={disabled ? color.text3 : color.text} />
        <View style={{ flex: 1 }}>
          <T s="headline" c={disabled ? color.text3 : color.text}>
            {title}
          </T>
          {sub ? (
            <T s="footnote" c={disabled ? color.text3 : color.text2}>
              {sub}
            </T>
          ) : null}
        </View>
        {disabled ? null : <Tick on={on} />}
      </View>
    </Press>
  );
}

export const payingText = (amount: number, by: PayKey) => (by === "card" ? `Finish paying ${rupees(amount)} on your bank's page.` : by === "upi" ? `Pay ${rupees(amount)} with any UPI app.` : `Approve ${rupees(amount)} in ${PAY_NAME[by]}.`);

/** The other app is open, or has just been closed: wait for the money to come in. */
export function PayingStep({ title = "Waiting for your payment", text, view, onCancel }: { title?: string; text: string; view?: PayView | null; onCancel: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: space.m }}>
      {view?.qr ? (
        <View style={{ alignSelf: "center", padding: space.m, borderRadius: radius.inner, backgroundColor: "#FFFFFF" }}>
          <Image source={{ uri: view.qr }} accessibilityLabel="Code for your UPI app" resizeMode="contain" style={{ width: 208, height: 208 }} />
        </View>
      ) : (
        <View style={{ height: 72, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator size="large" color={color.greenText} />
        </View>
      )}
      <T s="title2" center style={{ marginTop: view?.qr ? space.l : space.s }}>
        {view?.qr ? "Scan with any UPI app" : title}
      </T>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
        {text} This moves on by itself.
      </T>
      {view?.links?.length ? (
        <View style={{ marginTop: space.l }}>
          <T s="footnote" c={color.text2} center>
            {view.links.length > 1 ? "Did no app open? Choose one:" : "Continue there:"}
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.s, marginTop: space.s }}>
            {view.links.map((l) => (
              <Chip key={l.name} title={l.name} onPress={() => void Linking.openURL(l.url)} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ height: space.l }} />
      <Link title="Cancel" onPress={onCancel} />
    </View>
  );
}
