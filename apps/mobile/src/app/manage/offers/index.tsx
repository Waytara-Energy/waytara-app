import { useRouter } from "expo-router";
import { BadgePercent, Plus } from "lucide-react-native";
import { mayEditOffer, offersOf, plural, offerText, unitOf, type Offer } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { Button } from "@/ui/buttons";
import { Empty, Group, Page, Row } from "@/ui/page";
import { color } from "@/ui/tokens";

/** Offers and discounts: who made them pays for them. A unit admin makes offers for the unit's own people and customers. */
export default function Offers() {
  const router = useRouter();
  const { site, seat } = useManage();
  const list = offersOf(site, seat);
  const may = mayEditOffer(seat, null);
  const whoText = (o: Offer) => ("all" in o.who ? "Everyone" : "unit" in o.who ? (unitOf(site, o.who.unit)?.name ?? "A unit") : plural(o.who.label));
  const row = (o: Offer) => (
    <Row key={o.id} icon={BadgePercent} tint={o.on ? undefined : color.text3} title={o.title} sub={`${whoText(o)} · ${offerText(o)}`} value={o.on ? `${o.used} used` : "Off"} valueTint={o.on ? undefined : color.text3} onPress={() => router.push(`/manage/offers/${o.id}`)} />
  );
  const on = list.filter((o) => o.on);
  const off = list.filter((o) => !o.on);
  return (
    <Page back="/manage" title="Offers and discounts" foot={may ? <Button title="New offer" icon={Plus} onPress={() => router.push("/manage/offers/new")} /> : undefined}>
      {list.length ? (
        <>
          {on.length ? <Group title="Running" note={seat.role === "unit" ? `Your offers are paid by you: their cost is added to your monthly bill from ${site.name}.` : "Whoever makes an offer pays for it. A unit's offer is added to that unit's monthly bill."}>{on.map(row)}</Group> : null}
          {off.length ? <Group title="Ended or off">{off.map(row)}</Group> : null}
        </>
      ) : (
        <Empty icon={BadgePercent} title="No offers yet" text="Give a discount, a lower price or free kWh, to everyone or only some people, on the days and hours you choose." />
      )}
    </Page>
  );
}
