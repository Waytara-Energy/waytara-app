// What a charge costs and how long it takes. No screen code, so it can be tested.

const round2 = (n: number) => Math.round(n * 100) / 100;

/** ₹1,23,456 or ₹12.50, grouped the Indian way. */
export function rupees(n: number): string {
  const [whole, dec] = (Number.isInteger(round2(n)) ? String(round2(Math.abs(n))) : round2(Math.abs(n)).toFixed(2)).split(".");
  const head = whole.slice(0, -3);
  return `${n < 0 ? "-" : ""}₹${head ? `${head.replace(/\B(?=(\d\d)+$)/g, ",")},` : ""}${whole.slice(-3)}${dec ? `.${dec}` : ""}`;
}

/** What was used of what was paid, and what goes back. Never more than was paid. */
export function billOf(paid: number, kwh: number, price: number) {
  const cost = Math.min(paid, round2(kwh * price));
  return { cost, back: round2(paid - cost) };
}

/** The GST that is inside an amount paid. */
export const gstIn = (amount: number, pct = 18) => round2((amount * pct) / (100 + pct));

/** A site's GST in %: none when the seller charges none (null), 18 % when not given. */
export const gstPct = (g?: number | null) => (g === null ? 0 : (g ?? 18));
/** An amount before tax with the GST added. */
export const withGst = (amount: number, pct: number) => round2(amount * (1 + pct / 100));

/** What an amount paid is made of: the energy before tax, and the GST in it, half CGST and half SGST (a charge in the seller's own state). */
export function taxOf(paid: number, pct: number) {
  const gst = pct ? round2(paid - paid / (1 + pct / 100)) : 0;
  const cgst = round2(gst / 2);
  return { base: round2(paid - gst), gst, cgst, sgst: round2(gst - cgst), half: pct / 2 };
}

export const minutesFor = (kwh: number, kw: number) => Math.ceil((kwh / kw) * 60 - 1e-9);
export function minutesText(min: number): string {
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`;
}
/** kWh to two decimals, rounded down like the bill (1.2093 kWh is billed and shown as 1.20). */
export const kwh2 = (kwh: number) => (Math.floor(kwh * 100 + 1e-6) / 100).toFixed(2);
export const kwhText = (kwh: number) => `${kwh2(kwh)} kWh`;

/** The kWh that are billed: two decimals, down. The receipt prints these, so price times kWh gives the amount on it. */
export const billedKwh = (kwh: number) => Math.floor(kwh * 100 + 1e-6) / 100;
