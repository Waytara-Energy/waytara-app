import * as React from "react";
import { View } from "react-native";
import { UserPlus, UserRound } from "lucide-react-native";
import { SERVER } from "@/data/live/on";
import { can, phoneFor, ROLES, unitOf, type Role } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { Button } from "@/ui/buttons";
import { Field } from "@/ui/field";
import { Chips } from "@/ui/manage-parts";
import { Empty, Group, Page, Row } from "@/ui/page";
import { Chip } from "@/ui/parts";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

const ASKABLE: Role[] = ["manager", "operator", "viewer"];

/** Who runs the site, with which role and chargers. WayTara sets roles; the owner asks for a new person here. */
export default function Team() {
  const m = useManage();
  const { site, seat } = m;
  const [asking, setAsking] = React.useState(false);
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [role, setRole] = React.useState<Role>("operator");
  if (!can(seat, "team"))
    return (
      <Page back="/manage" title="Team">
        <Empty icon={UserRound} title="Only for the owner" text="The site's owner sees the team." />
      </Page>
    );
  const send = () => {
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (!name.trim() || !/^[6-9]\d{9}$/.test(digits)) return say("Name and number", "Their name and 10-digit mobile number.");
    m.askTeam({ id: `t${Date.now()}`, name: name.trim(), phone: digits, role, chargers: null, asked: !SERVER });
    setAsking(false);
    setName("");
    setPhone("");
    // on the server the owner adds them directly (it says so itself when it is done)
    if (!SERVER) say("Sent to WayTara", "Design only. WayTara checks the request, sets the role and the chargers, and the person can then sign in with their number.");
  };
  const chargersText = (ids: string[] | null) => (ids ? ids.map((id) => site.chargers.find((c) => c.id === id)?.name).filter(Boolean).join(", ") : "All chargers");
  return (
    <Page back="/manage" title="Team" foot={asking ? undefined : <Button title={SERVER ? "Add someone" : "Ask WayTara to add someone"} icon={UserPlus} onPress={() => setAsking(true)} />}>
      {asking ? (
        <Group title={SERVER ? "Add a team member" : "Ask for a new team member"} note={SERVER ? "They sign in with this number and see every charger of the site. A store or flat gets its admin on its own page." : "WayTara sets the role and the chargers, usually the same day."}>
          <View style={{ padding: space.l, gap: space.m }}>
            <Field label="Name" placeholder="Name" value={name} onChangeText={setName} maxLength={40} />
            <Field label="Mobile number" lead="+91" placeholder="Mobile number" value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d ]/g, ""))} keyboardType="phone-pad" maxLength={12} />
            <Chips>
              {ASKABLE.map((r) => (
                <Chip key={r} title={ROLES[r].title} on={role === r} onPress={() => setRole(r)} />
              ))}
            </Chips>
            <T s="footnote" c={color.text3}>
              {ROLES[role].text}
            </T>
            <View style={{ flexDirection: "row", gap: space.m }}>
              <Button title="Cancel" quiet onPress={() => setAsking(false)} style={{ flex: 1 }} />
              <Button title={SERVER ? "Add" : "Send"} onPress={send} style={{ flex: 1 }} />
            </View>
          </View>
        </Group>
      ) : null}

      <Group title={`${site.team.length} people`}>
        {site.team.map((t) => (
          <Row
            key={t.id}
            icon={UserRound}
            tint={t.asked ? color.text3 : undefined}
            title={t.name}
            sub={`${phoneFor(t.phone, true)} · ${t.unitId ? (unitOf(site, t.unitId)?.name ?? "") : chargersText(t.chargers)}`}
            value={t.asked ? "Waiting for WayTara" : ROLES[t.role].title}
            valueTint={t.asked ? color.amber : undefined}
          />
        ))}
      </Group>

      <Group title="What each role may do">
        {(Object.keys(ROLES) as Role[]).map((r) => (
          <Row key={r} title={ROLES[r].title} sub={ROLES[r].text} />
        ))}
      </Group>
    </Page>
  );
}
