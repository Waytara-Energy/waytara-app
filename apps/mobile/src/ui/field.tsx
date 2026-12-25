import * as React from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { X, type LucideIcon } from "lucide-react-native";
import { Press } from "./buttons";
import { T } from "./text";
import { color, radius, size, type } from "./tokens";

/** One line of typing: a plain fill, a lead ("+91" or an icon), and a clear button once there is something in it. */
export const Field = React.forwardRef<React.ComponentRef<typeof TextInput>, TextInputProps & { lead?: string; icon?: LucideIcon; label: string; pill?: boolean; /** at the end, in place of the clear button: a short action or a badge */ tail?: React.ReactNode }>(function Field({ lead, icon: Icon, label, pill, tail, value, onChangeText, style, ...p }, ref) {
  const [focus, setFocus] = React.useState(false);
  return (
    <View
      style={{
        minHeight: size.field,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingLeft: 16,
        borderRadius: pill ? size.field / 2 : radius.inner,
        borderCurve: "continuous",
        backgroundColor: color.fill,
        borderWidth: 1,
        borderColor: focus ? color.greenText : "transparent",
      }}
    >
      {Icon ? <Icon size={20} strokeWidth={1.75} color={color.text3} /> : null}
      {lead ? (
        <>
          <T s="headline">{lead}</T>
          <View style={{ width: 1, height: 20, backgroundColor: color.line }} />
        </>
      ) : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={color.text3}
        selectionColor={color.greenText}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={1.4}
        value={value}
        onChangeText={onChangeText}
        {...p}
        onFocus={(e) => {
          setFocus(true);
          p.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          p.onBlur?.(e);
        }}
        // the browser's own focus ring is replaced by the green edge
        style={[{ flex: 1, minWidth: 0, height: size.field - 2, color: color.text, fontSize: type.body.fontSize, fontFamily: type.body.fontFamily, padding: 0 }, { outlineStyle: "none" } as object, style]}
      />
      {tail ? (
        <View style={{ paddingRight: 6 }}>{tail}</View>
      ) : value ? (
        <Press label={`Clear ${label.toLowerCase()}`} onPress={() => onChangeText?.("")} buzz={false}>
          <View style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center" }}>
            <X size={18} color={color.text3} />
          </View>
        </Press>
      ) : (
        <View style={{ width: 16 }} />
      )}
    </View>
  );
});
