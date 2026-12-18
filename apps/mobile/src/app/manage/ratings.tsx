import { View } from "react-native";
import { MessageSquareWarning, Star } from "lucide-react-native";
import { mayOpen } from "@/data/manage";
import { useManage } from "@/data/manage-store";
import { Card, NotYours, Stars, when } from "@/ui/manage-parts";
import { Empty, Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, space } from "@/ui/tokens";

/** What drivers said: ratings, and the problems they reported. Only WayTara answers reports; the site sees them without the driver's number. */
export default function Ratings() {
  const { site, seat } = useManage();
  const avg = site.reviews.length ? site.reviews.reduce((a, r) => a + r.stars, 0) / site.reviews.length : 0;
  if (!mayOpen(seat, "ratings")) return <NotYours />;
  const name = (id: string) => site.chargers.find((c) => c.id === id)?.name ?? "";
  return (
    <Page back="/manage" title="Ratings and reports">
      {site.reviews.length ? (
        <Card>
          <View style={{ alignItems: "center", gap: space.s }}>
            <T s="hero">{avg.toFixed(1)}</T>
            <Stars n={avg} at={20} />
            <T s="subhead" c={color.text2}>
              {site.reviews.length} ratings
            </T>
          </View>
        </Card>
      ) : null}

      {site.reports.length ? (
        <Group title="Reports" note="WayTara answers every report and tells you when your charger needs something. You do not see the driver's number.">
          {site.reports.map((r) => (
            <Row key={r.id} icon={MessageSquareWarning} tint={r.state === "open" ? color.amber : undefined} title={r.problem} sub={`${name(r.charger)} · ${when(r.at)}\n${r.answer ?? "WayTara is on it"}`} value={r.state === "open" ? "Open" : "Answered"} />
          ))}
        </Group>
      ) : null}

      {site.reviews.length ? (
        <Group title="What drivers said">
          {site.reviews.map((r) => (
            <View key={r.id} style={{ padding: space.l, gap: space.xs }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Stars n={r.stars} />
                <T s="footnote" c={color.text3}>
                  {when(r.at)}
                </T>
              </View>
              <T s="body">{r.text}</T>
              <T s="footnote" c={color.text2}>
                {r.who}
              </T>
            </View>
          ))}
        </Group>
      ) : (
        <Empty icon={Star} title="No ratings yet" text="Drivers can rate the site once, after they charged here." />
      )}
    </Page>
  );
}
