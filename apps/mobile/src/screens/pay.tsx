import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { ArrowLeft, CreditCard, Wallet, type LucideIcon } from "lucide-react-native";
import { Button, Circle, Link, Press } from "@/ui/buttons";
import { haptic } from "@/ui/haptics";
import { useShort } from "@/ui/keypad";
import { Badge, Tick } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, radius, size, space } from "@/ui/tokens";
import { gstIn, rupees } from "@/data/money";
import type { Charger } from "@/data/chargers";
import { PAY_NAME, type PayKey } from "@/data/store";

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

/** The bill before paying: the energy, the discount and the tax that is already in the price. */
function Summary({ bill, amount }: { bill: Bill; amount: number }) {
  const { c, kwh } = bill;
  const short = useShort();
  const full = c.was ? Math.round(kwh * c.was * 100) / 100 : amount;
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
    <View style={{ marginTop: short ? space.s : space.l, paddingHorizontal: space.l, paddingVertical: short ? space.s : space.l, gap: short ? 2 : 6, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(255,255,255,0.06)" }}>
      {line(`${kwh.toFixed(1)} kWh at ${rupees(c.was ?? c.price)}/kWh`, rupees(full))}
      {c.was ? line("Discount of this site", `-${rupees(Math.round((full - amount) * 100) / 100)}`, color.greenText) : null}
      {line("GST (18%), already in the price", rupees(gstIn(amount)))}
      <View style={{ height: 1, marginVertical: 4, backgroundColor: color.line }} />
      <View accessible style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold" }}>
          To pay now
        </T>
        <T s="subhead" style={{ fontFamily: "Poppins_600SemiBold", fontVariant: ["tabular-nums"] }}>
          {rupees(amount)}
        </T>
      </View>
    </View>
  );
}

/** How to pay: the wallet when it covers the amount, with AutoPay for what is missing (no `balance`: adding money to it), a UPI app, or a card. */
export function PayStep({ amount, balance, can = balance, by, setBy, failed, note, bill, onAdd, onBack, onPay }: { amount: number; bill?: Bill; /** adds money to the wallet */ onAdd?: () => void; balance?: number; can?: number; by: PayKey; setBy: (k: PayKey) => void; failed?: boolean; note: string; onBack: () => void; onPay: () => void }) {
  const short = useShort();
  const enough = can !== undefined && can >= amount;
  /** what AutoPay may have to pay of it */
  const bank = balance !== undefined && enough && balance < amount ? amount - Math.max(0, balance) : 0;
  const pick = (k: PayKey) => {
    haptic.pick();
    setBy(k);
  };
  return (
    <View style={{ padding: pad, paddingBottom: space.l }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Circle icon={ArrowLeft} label="Back to the amount" onPress={onBack} inCard />
        <T s="title2" style={{ flex: 1 }}>
          {balance === undefined ? "Add" : "Pay"} {rupees(amount)}
        </T>
      </View>
      {failed ? (
        <View accessibilityLiveRegion="assertive" style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(252,165,165,0.12)" }}>
          <T s="subhead" c={color.red}>
            The payment did not go through. Nothing was taken. Try again or choose another way.
          </T>
        </View>
      ) : null}
      {bill ? <Summary bill={bill} amount={amount} /> : null}
      <View accessibilityRole="radiogroup" style={{ marginTop: short ? space.s : space.m }}>
        {balance !== undefined ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s }}>
            <View style={{ flex: 1 }}>
              <Way icon={Wallet} title={enough && balance >= 0 ? `Wallet balance ${rupees(balance)}` : "Wallet balance"} sub={enough ? (bank ? `Up to ${rupees(bank)} is paid by AutoPay` : undefined) : balance < 0 ? `${rupees(-balance)} is due` : `${rupees(balance)}, too low`} on={by === "wallet"} disabled={!enough} onPress={() => pick("wallet")} />
            </View>
            {!enough && onAdd ? (
              <Press label="Add money to the wallet" onPress={onAdd}>
                <View style={{ height: size.tap, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: space.m, borderRadius: size.tap / 2, backgroundColor: "rgba(74,222,128,0.16)" }}>
                  <T s="footnote" numberOfLines={1} c={color.greenText} maxFontSizeMultiplier={1.2} style={{ fontFamily: "Poppins_600SemiBold" }}>
                    Add money
                  </T>
                </View>
              </Press>
            ) : null}
          </View>
        ) : null}
        <T s="footnote" c={color.text2} style={{ marginTop: short ? 4 : space.m, marginBottom: short ? 4 : space.s }}>
          UPI apps
        </T>
        <UpiApps by={by} onPick={setBy} />
        <View style={{ height: space.s }} />
        <Way icon={CreditCard} title="Card or net banking" on={by === "card"} onPress={() => pick("card")} />
      </View>
      {failed ? null : (
        <T s="footnote" c={color.text2} style={{ marginTop: short ? 4 : space.m }}>
          {by === "wallet" ? `Only what you charge is taken from your wallet.${bank ? " Your bank pays what is missing, usually tomorrow." : ""}` : note}
        </T>
      )}
      <Button title={by === "card" ? `Pay ${rupees(amount)} by card` : by === "wallet" ? `Pay ${rupees(amount)} from the wallet` : `Pay with ${PAY_NAME[by]}`} onPress={onPay} style={{ marginTop: short ? space.m : space.xl, marginHorizontal: space.l - pad }} />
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

export const payingText = (amount: number, by: PayKey) => (by === "card" ? `Finish paying ${rupees(amount)} on your bank's page.` : `Approve ${rupees(amount)} in ${PAY_NAME[by]}.`);

/** The other app is open, or has just been closed: wait for the money to come in. */
export function PayingStep({ title = "Waiting for your payment", text, onCancel }: { title?: string; text: string; onCancel: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: space.m }}>
      <View style={{ height: 72, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={color.greenText} />
      </View>
      <T s="title2" center style={{ marginTop: space.s }}>
        {title}
      </T>
      <T s="subhead" c={color.text2} center style={{ marginTop: space.s }}>
        {text} This moves on by itself.
      </T>
      <View style={{ height: space.l }} />
      <Link title="Cancel" onPress={onCancel} />
    </View>
  );
}
