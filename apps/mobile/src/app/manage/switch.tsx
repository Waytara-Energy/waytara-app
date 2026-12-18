import { useRouter } from "expo-router";
import { PlugZap } from "lucide-react-native";
import { SERVER } from "@/data/live/on";
import { KIND_NAME, ROLES } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { goBack } from "@/ui/back";
import { Choice, Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color } from "@/ui/tokens";

/** Change the site, go back to charging, and (design only) look as somebody else. */
export default function Switch() {
  const router = useRouter();
  const m = useManage();
  return (
    <Page back="/manage" title="Switch">
      <Group>
        <Row icon={PlugZap} title="Charge my car" sub="Back to the map and your own charges" tint={color.greenText} onPress={() => router.dismissTo("/")} />
      </Group>

      <Group title="Your role here" note={SERVER ? (m.seat.role === "owner" ? "WayTara made you the owner. You give your team their roles and chargers." : "The site's owner gives you your role and chargers. Ask them to change it.") : "WayTara sets your role and gives you your sites and chargers. Ask your site's owner or WayTara to change it."}>
        <Row title={ROLES[m.seat.role].title} sub={ROLES[m.seat.role].text} />
      </Group>

      {m.sites.length > 1 ? (
        <Group title="Your sites">
          {m.sites.map((s) => (
            <Choice
              key={s.id}
              title={s.name}
              sub={`${KIND_NAME[s.kind]} · ${ROLES[m.persona.seats[s.id].role].title}`}
              on={s.id === m.site.id}
              onPress={() => {
                m.pickSite(s.id);
                goBack(router, "/manage");
              }}
            />
          ))}
        </Group>
      ) : null}

      {SERVER ? null : (
        <>
      <Group title="Design: see it as" note="Only while we design. Each person sees only what their role allows.">
        {m.personas.map((p) => (
          <Choice key={p.id} title={`${p.name} · ${ROLES[Object.values(p.seats)[0].role].title}`} sub={p.text} on={p.id === m.persona.id} onPress={() => {
              m.pickPersona(p.id);
              goBack(router, "/manage");
            }} />
        ))}
      </Group>

      <Group>
        <Row title="Start the sample again" sub="Undo everything changed here" onPress={() => m.reset()} />
      </Group>
      <T s="footnote" c={color.text3} center>
        Made-up data. Nothing is sent or saved.
      </T>
        </>
      )}
    </Page>
  );
}
