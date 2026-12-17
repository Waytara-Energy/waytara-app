import * as React from "react";
import { Redirect } from "expo-router";
import { call, errorOf } from "@/data/live/api";
import { LIVE } from "@/data/live/on";
import { SAMPLES, useSample } from "@/data/live/sample";
import { Group, Page, Row } from "@/ui/page";
import { say } from "@/ui/say";
import { T } from "@/ui/text";
import { color } from "@/ui/tokens";

/** The website's sample data, for WayTara's own test numbers: the server answers as if somebody else were signed in, and nothing is saved anywhere. */
export default function Samples() {
  const { on, may } = useSample();
  const [busy, setBusy] = React.useState(false);
  if (!LIVE || may === false) return <Redirect href="/" />;
  const pick = async (scenario: string | null) => {
    if (busy) return;
    setBusy(true);
    const r = await call("sample", { scenario });
    // everything is read again, as the other driver
    if (r.ok) return window.location.assign("/");
    setBusy(false);
    say("That did not work", errorOf(r));
  };
  return (
    <Page title="Sample data">
      <T s="subhead" c={color.text2}>
        Try the site as another driver, with made-up chargers all over Chennai. Nothing is charged or paid, and real data is not touched.
      </T>
      <Group title="Show the site as">
        {SAMPLES.map((x) => (
          <Row key={x.id} title={x.title} sub={x.text} value={on === x.id ? "On" : undefined} valueTint={color.greenText} onPress={() => void pick(x.id)} />
        ))}
      </Group>
      {on ? (
        <Group>
          <Row title="Back to real data" tint={color.greenText} onPress={() => void pick(null)} />
        </Group>
      ) : null}
    </Page>
  );
}
