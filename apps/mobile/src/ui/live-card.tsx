import * as React from "react";
import { Platform } from "react-native";
import { liveCard } from "../../modules/live-charge";
import { carPicture } from "@/data/car-picture";
import { payPrice } from "@/data/chargers";
import { liveText } from "@/data/live-text";
import { useStore } from "@/data/store";

/** While the app is open, the live charging card on the lock screen shows the same numbers as the charging screen; closed, pushes take over. */
export function LiveCardSync() {
  const s = useStore();
  const shown = React.useRef(false);
  const l = s.live;
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    if (l) {
      shown.current = true;
      liveCard.show(liveText({ site: l.c.site, kwh: l.kwh, price: payPrice(l.c), paid: l.paid, free: l.by === "free", target: l.target, kw: l.kw ?? null, lost: l.lost }), carPicture(l.car)?.key ?? "");
    } else if (shown.current) {
      // only after a charge this app showed: at the start the charge is not loaded yet, and a push may have drawn the card
      shown.current = false;
      liveCard.clear();
    }
  }, [l]);
  return null;
}
