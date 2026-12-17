import { Platform, View } from "react-native";
import { BellRing, LocateFixed, type LucideIcon } from "lucide-react-native";
import { Button } from "@/ui/buttons";
import { Badge } from "@/ui/parts";
import { T } from "@/ui/text";
import { color, pad, space } from "@/ui/tokens";

// Shown once, just before the phone itself asks. Apple's rule: say why, and offer one button that leads to the phone's question. The choice
// to refuse is made there, so there is no "Not now" here (an app with one can be turned down in the review).

function Ask({ icon, title, text, onNext }: { icon: LucideIcon; title: string; text: string; onNext: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ padding: pad, paddingBottom: space.l }}>
      <Badge icon={icon} at={56} bg={color.green} />
      <T s="title2" style={{ marginTop: space.l }}>
        {title}
      </T>
      <T s="subhead" c={color.text2} style={{ marginTop: space.xs }}>
        {text}
      </T>
      <Button title="Continue" onPress={onNext} style={{ marginTop: space.xl, marginHorizontal: space.l - pad }} />
    </View>
  );
}

/** On the website it is the browser that asks, for the site. */
const NEXT = Platform.OS === "web" ? "Your browser asks next if this site may" : "Your phone asks next if the app may";

export const AskLocation = ({ onNext }: { onNext: () => void }) => <Ask icon={LocateFixed} title="Chargers near you" text={`${NEXT} use your location. With it we show the nearest chargers first. We do not keep where you are.`} onNext={onNext} />;

export const AskNotify = ({ charging, onNext }: { charging: boolean; onNext: () => void }) => (
  <Ask icon={BellRing} title={charging ? "Know when your car is ready" : "Do not miss your booking"} text={`${NEXT} notify you. ${charging ? "We tell you when charging is done, or if it stops early." : "We remind you before your time, and when the 5 minutes to start begin."} No advertising.`} onNext={onNext} />
);
