import Svg, { Path } from "react-native-svg";
import type { LucideIcon } from "lucide-react-native";

/** A compass needle: the red half points north, the white half south. Drawn the size of an icon, so it fits a round button. */
function Needle({ size = 20 }: { size?: number | string }) {
  const s = Number(size) || 20;
  return (
    <Svg width={s * 1.2} height={s * 1.2} viewBox="0 0 24 24">
      <Path d="M12 1.5 16.2 12H7.8Z" fill="#EF4444" />
      <Path d="M12 22.5 7.8 12h8.4Z" fill="#F4F7F5" />
    </Svg>
  );
}

export const NeedleIcon = Needle as unknown as LucideIcon;
