import { Text, type TextProps } from "react-native";
import { color, type, type TypeStyle } from "./tokens";

/** Text in one of the text styles. It grows with the phone's text size; big numbers grow less, so they still fit. */
export function T({ s = "body", c = color.text, center, style, ...p }: TextProps & { s?: TypeStyle; c?: string; center?: boolean }) {
  return <Text maxFontSizeMultiplier={s === "hero" ? 1.15 : 1.6} {...p} style={[type[s], { color: c }, center && { textAlign: "center" }, style]} />;
}
