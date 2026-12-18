import { View } from "react-native";
import { useRouter } from "expo-router";
import { Building2, Plus } from "lucide-react-native";
import { mayEditUnit, mayOpen, UNIT_NAME, unitsOf } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { NotYours } from "@/ui/manage-parts";
import { Button } from "@/ui/buttons";
import { Empty, Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** Stores, flats, rooms or teams: each gets its own chargers, a monthly cap, and an admin who runs its own people and offers. */
export default function Units() {
  const router = useRouter();
  const { site, seat } = useManage();
  const names = UNIT_NAME[site.kind];
  const may = mayEditUnit(seat);
  if (!mayOpen(seat, "units")) return <NotYours />;
  return (
    <Page back="/manage" title={names.many} foot={may ? <Button title={`Add a ${names.one.toLowerCase()}`} icon={Plus} onPress={() => router.push("/manage/units/new")} /> : undefined}>
      <View style={{ gap: space.xs }}>
        <T s="subhead" c={color.text2}>
          {may ? `Give a ${names.one.toLowerCase()} some of your chargers. Its admin then adds their own people, sets their limits and makes offers, only on those chargers. You see and can change all of it.` : `The ${names.many.toLowerCase()} on your chargers. Only the site's owner or manager changes them.`}
        </T>
      </View>
      {unitsOf(site, seat).length ? (
        <Group>
          {unitsOf(site, seat).map((u) => {
            const people = site.people.filter((p) => p.unitId === u.id).length;
            return (
              <Row
                key={u.id}
                icon={Building2}
                title={u.name}
                sub={`${u.admin.name} · ${u.chargers.length} ${u.chargers.length === 1 ? "charger" : "chargers"} · ${people} ${people === 1 ? "person" : "people"}`}
                value={u.month ? `${Math.round(u.used)}/${u.month} kWh` : `${Math.round(u.used)} kWh`}
                valueTint={u.month && u.used / u.month > 0.9 ? color.amber : undefined}
                onPress={() => router.push(`/manage/units/${u.id}`)}
              />
            );
          })}
        </Group>
      ) : (
        <Empty icon={Building2} title={`No ${names.many.toLowerCase()} yet`} text={`Add a ${names.one.toLowerCase()} and give it chargers.`} />
      )}
    </Page>
  );
}
