import * as React from "react";
import { CHARGERS, type Charger } from "./chargers";
import { billedKwh, billOf } from "./money";
import type { Vehicle } from "./vehicles";
import { haptic } from "@/ui/haptics";

// The sample account behind the design: who is signed in, the wallet, past charges and the charge that is running. It lives above the pages,
// so a charge goes on while another page is open. The real app fills the same fields from the server.

export const STEPS = ["phone", "code", "you", "vehicle", "finding", "chargers", "amount", "allowance", "pay", "paying", "charging", "done", "nolocation", "nointernet", "empty"] as const;
export type Step = (typeof STEPS)[number];

export type PayKey = "wallet" | "gpay" | "phonepe" | "paytm" | "bhim" | "card" | "free";
export const PAY_NAME: Record<PayKey, string> = { wallet: "Wallet", gpay: "Google Pay", phonepe: "PhonePe", paytm: "Paytm", bhim: "BHIM", card: "Card or net banking", free: "Free allowance" };

export interface Charge {
  id: string;
  c: Charger;
  kwh: number;
  by: PayKey;
  /** paid before the charge, or set aside in the wallet; 0 for a free one */
  paid: number;
  cost: number;
  back: number;
  start: number;
  end: number;
  stars?: number;
}
export interface Live {
  c: Charger;
  by: PayKey;
  paid: number;
  target: number;
  kwh: number;
}
export interface Entry {
  id: string;
  kind: "add" | "charge" | "out";
  text: string;
  at: number;
  amount: number;
}

const DAY = 86_400_000;
const past = (id: string, at: number, days: number, hour: number, kwh: number, by: PayKey, paid: number): Charge => {
  const c = CHARGERS[at];
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 12, 0, 0);
  const bill = by === "free" ? { cost: 0, back: 0 } : billOf(paid, kwh, c.price);
  return { id, c, kwh, by, paid, ...bill, start: d.getTime(), end: d.getTime() + (kwh / c.kw) * 3_600_000 };
};

/** Design only: a whole charge takes this many seconds. */
const SECONDS = 60;

function useStoreValue() {
  const [signedIn, setSignedIn] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [car, setCar] = React.useState<Vehicle | null>(null);
  const [favs, setFavs] = React.useState<string[]>([]);
  const [tell, setTell] = React.useState<string[]>([]);
  const [notify, setNotify] = React.useState(true);
  const [payLater, setPayLater] = React.useState(false);
  const [balance, setBalance] = React.useState(240);
  const [first] = React.useState(() => ({
    charges: [past("7F3A21", 0, 2, 18, 12.4, "gpay", 300), past("5C90E4", 2, 5, 21, 8, "free", 0), past("41B7D2", 1, 11, 9, 18.5, "wallet", 400), past("2E66A8", 0, 34, 17, 20, "phonepe", 300)],
  }));
  const [charges, setCharges] = React.useState<Charge[]>(first.charges);
  const [entries, setEntries] = React.useState<Entry[]>(() => [
    { id: "e2", kind: "charge", text: first.charges[2].c.site, at: first.charges[2].end, amount: -first.charges[2].cost },
    { id: "e1", kind: "add", text: "Google Pay", at: first.charges[2].start - 600_000, amount: 500 },
  ]);
  const [live, setLive] = React.useState<Live | null>(null);
  const [last, setLast] = React.useState<Charge | null>(null);
  /** what another page asks of the map page: show this charger, or this step */
  const [ask, setAsk] = React.useState<{ charger?: string; step?: Step } | null>(null);
  /** design only: let the next payment fail */
  const [payFails, setPayFails] = React.useState(false);

  const start = React.useCallback((c: Charger, by: PayKey, paid: number, target: number) => {
    setLast(null);
    setLive({ c, by, paid, target, kwh: 0 });
  }, []);

  const finish = React.useCallback((run: Live) => {
    const l = { ...run, kwh: billedKwh(run.kwh) };
    const bill = l.by === "free" ? { cost: 0, back: 0 } : billOf(l.paid, l.kwh, l.c.price);
    const end = Date.now();
    const done: Charge = { id: end.toString(16).slice(-6).toUpperCase(), c: l.c, kwh: l.kwh, by: l.by, paid: l.paid, ...bill, start: end - (l.kwh / l.c.kw) * 3_600_000, end };
    setLive(null);
    setLast(done);
    setCharges((x) => [done, ...x]);
    if (l.by === "wallet") {
      setBalance((b) => Math.round((b - bill.cost) * 100) / 100);
      setEntries((x) => [{ id: done.id, kind: "charge", text: l.c.site, at: end, amount: -bill.cost }, ...x]);
    }
    haptic.good();
  }, []);

  React.useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      const kwh = Math.min(live.target, live.kwh + live.target / (SECONDS * 2));
      if (kwh >= live.target - 1e-6) finish({ ...live, kwh: live.target });
      else setLive({ ...live, kwh });
    }, 500);
    return () => clearTimeout(t);
  }, [live, finish]);

  const move = (kind: "add" | "out", amount: number, text: string) => {
    setBalance((b) => Math.round((b + (kind === "add" ? amount : -amount)) * 100) / 100);
    setEntries((x) => [{ id: String(Date.now()), kind, text, at: Date.now(), amount: kind === "add" ? amount : -amount }, ...x]);
  };
  /** set aside in the wallet for the charge that is running */
  const held = live?.by === "wallet" ? live.paid : 0;
  const flip = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string) => set((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  const rate = (id: string, stars: number) => {
    setCharges((x) => x.map((c) => (c.id === id ? { ...c, stars } : c)));
    setLast((l) => (l?.id === id ? { ...l, stars } : l));
  };
  const signOut = () => {
    setSignedIn(false);
    setPhone("");
    setAsk({ step: "phone" });
  };

  return { signedIn, setSignedIn, phone, setPhone, name, setName, email, setEmail, car, setCar, favs, fav: flip(setFavs), tell, tellMe: flip(setTell), notify, setNotify, payLater, setPayLater, balance, held, entries, move, charges, live, last, start, stop: () => live && finish(live), rate, ask, setAsk, payFails, setPayFails, signOut };
}

const Store = React.createContext<ReturnType<typeof useStoreValue> | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <Store.Provider value={useStoreValue()}>{children}</Store.Provider>;
}
export function useStore() {
  const s = React.useContext(Store);
  if (!s) throw new Error("StoreProvider is missing");
  return s;
}

const D = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const H = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
export const dayText = (t: number) => D.format(t);
export const timeText = (t: number) => `${D.format(t)}, ${H.format(t)}`;
export const monthText = (t: number) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(t);
