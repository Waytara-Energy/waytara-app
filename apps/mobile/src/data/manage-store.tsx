import { say } from "@/ui/say";
import * as React from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { PlugZap } from "lucide-react-native";
import { SERVER } from "./live/on";
import { useServerManage } from "./server/manage";
import { Empty } from "@/ui/page";
import { Button } from "@/ui/buttons";
import { color, space } from "@/ui/tokens";
import { PERSONAS, sampleSites, type Band, type SiteInfo, type MBooking, type MCharger, type Offer, type Person, type Persona, type Seat, type Site, type TeamMember, type Unit } from "./manage";

// The management mode's sample state: which person is looking, which site, and what they changed. DESIGN ONLY: nothing is sent anywhere and it is
// gone when the app is closed.

const param = (k: string) => (Platform.OS === "web" && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get(k) : null);

function useManageState() {
  const [sites, setSites] = React.useState<Site[]>(() => sampleSites());
  // design only: on the web "?as=store" (and "&site=marina") opens the page as that person, for testing each role by its address
  const [personaId, setPersonaId] = React.useState(() => PERSONAS.find((p) => p.id === param("as"))?.id ?? PERSONAS[0].id);
  const persona: Persona = PERSONAS.find((p) => p.id === personaId) ?? PERSONAS[0];
  const mine = sites.filter((s) => persona.seats[s.id]);
  const [siteId, setSiteId] = React.useState(() => mine.find((s) => s.id === param("site"))?.id ?? mine[0]?.id ?? sites[0].id);
  const site = mine.find((s) => s.id === siteId) ?? mine[0];
  const seat: Seat = persona.seats[site.id];

  /** Changes the open site. */
  const edit = React.useCallback(
    (change: (s: Site) => Site) => {
      setSites((all) => all.map((s) => (s.id === site.id ? change(s) : s)));
    },
    [site.id],
  );
  const put = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]);

  return {
    sites: mine,
    site,
    seat,
    persona,
    personas: PERSONAS,
    pickPersona: (id: string) => {
      setPersonaId(id);
      const p = PERSONAS.find((x) => x.id === id) ?? PERSONAS[0];
      setSiteId(Object.keys(p.seats)[0]);
    },
    pickSite: (id: string) => setSiteId(id),
    charger: (id: string) => site.chargers.find((c) => c.id === id) ?? null,
    setCharger: (id: string, patch: Partial<MCharger>) => edit((s) => ({ ...s, chargers: s.chargers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    stop: (id: string) =>
      edit((s) => ({
        ...s,
        chargers: s.chargers.map((c) => {
          if (c.id !== id || !c.session) return c;
          const kwh = Math.round(((Date.now() - c.session.start) / 3_600_000) * c.session.kw * 10) / 10;
          return { ...c, status: "free", session: undefined, today: { kwh: c.today.kwh + kwh, money: c.today.money + (c.session.by === "Free" ? 0 : Math.round(kwh * c.price)), charges: c.today.charges + 1 } };
        }),
      })),
    start: (id: string, who: string) => edit((s) => ({ ...s, chargers: s.chargers.map((c) => (c.id === id ? { ...c, status: "charging", note: undefined, session: { who, phone: "9999900099", car: "Plugged-in car", start: Date.now(), kw: Math.min(c.kw, 7.2), by: "Free", staff: true } } : c)) })),
    savePerson: (p: Person) => edit((s) => ({ ...s, people: put(s.people, p) })),
    /** Answers a Request access: allow (the driver pays the charger's price), allow free, or no. */
    answerJoin: (id: string, _allow: boolean, _free = false) => edit((s) => ({ ...s, joins: (s.joins ?? []).filter((j) => j.id !== id) })),
    removePerson: (id: string) => edit((s) => ({ ...s, people: s.people.filter((p) => p.id !== id) })),
    saveOffer: (o: Offer) => edit((s) => ({ ...s, offers: put(s.offers, o) })),
    saveSiteInfo: async (info: SiteInfo): Promise<string | null> => {
      edit((s) => ({ ...s, info }));
      return null;
    },
    saveSiteGst: async (gstin: string | null): Promise<string | null> => {
      edit((s) => ({ ...s, gst: gstin, gstRate: gstin ? 18 : 0 }));
      return null;
    },
    setBands: async (id: string, bands: Band[]): Promise<string | null> => {
      edit((s) => ({ ...s, chargers: s.chargers.map((c) => (c.id === id ? { ...c, bands } : c)) }));
      return null;
    },
    removeOffer: (id: string) => edit((s) => ({ ...s, offers: s.offers.filter((o) => o.id !== id) })),
    saveUnit: (u: Unit) => edit((s) => ({ ...s, units: put(s.units, u) })),
    removeUnit: (id: string) => edit((s) => ({ ...s, units: s.units.filter((u) => u.id !== id), people: s.people.map((p) => (p.unitId === id ? { ...p, unitId: null, paused: true } : p)) })),
    setBooking: (id: string, state: MBooking["state"]) => edit((s) => ({ ...s, bookings: s.bookings.map((b) => (b.id === id ? { ...b, state } : b)) })),
    restart: (_id: string) => {},
    check: async (_id: string) => say("Charger answered", "Design only. The real charger answers in about half a second."),
    askTeam: (m: TeamMember) => edit((s) => ({ ...s, team: [...s.team, m] })),
    reset: () => setSites(sampleSites()),
  };
}

export type Manage = ReturnType<typeof useManageState>;
const Ctx = React.createContext<Manage | null>(null);

function SampleManage({ children }: { children: React.ReactNode }) {
  const m = useManageState();
  return <Ctx.Provider value={m}>{children}</Ctx.Provider>;
}

/** On WayTara's own Supabase: the sites this person runs, as the database gives them. */
function ServerManage({ children, home }: { children: React.ReactNode; home: () => void }) {
  const s = useServerManage();
  const box = (inside: React.ReactNode) => <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: "center", padding: space.xl }}>{inside}</View>;
  if (s.loading) return box(<ActivityIndicator size="large" color={color.greenText} />);
  if (s.failed && !s.m)
    return box(
      <>
        <Empty icon={PlugZap} title="WayTara cannot be reached" text="Check your internet and try again." />
        <Button title="Try again" onPress={() => void s.reload()} />
      </>,
    );
  if (!s.m)
    return box(
      <>
        <Empty icon={PlugZap} title="No chargers to manage" text="When a site's owner adds your number to their team, their chargers show here." />
        <Button title="Back to charging" quiet onPress={home} />
      </>,
    );
  return <Ctx.Provider value={s.m}>{children}</Ctx.Provider>;
}

export function ManageProvider({ children, home = () => {} }: { children: React.ReactNode; home?: () => void }) {
  return SERVER ? <ServerManage home={home}>{children}</ServerManage> : <SampleManage>{children}</SampleManage>;
}

export function useManage(): Manage {
  const m = React.useContext(Ctx);
  if (!m) throw new Error("useManage outside ManageProvider");
  return m;
}
