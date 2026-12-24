import * as React from "react";
import { Image, Keyboard, Linking, Platform, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { ArrowUp, FileText, Headset, Paperclip, Star, X, type LucideIcon } from "lucide-react-native";
import type { Pick, Shown } from "@/data/help";
import { timeText } from "@/data/store";
import { Button, Circle, Press } from "@/ui/buttons";
import { choose, say } from "@/ui/say";
import { T } from "@/ui/text";
import { bgAlpha, color, margin, pad, radius, size, space } from "@/ui/tokens";

/** How high the keyboard is: the window does not shrink for it on Android, so the chat makes room itself. */
export function useKeyboard() {
  const [h, setH] = React.useState(0);
  React.useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

/** A chat page like WhatsApp: a faded header with who you write to and a close button, the messages, and what is at the bottom. */
export function ChatFrame({ title, sub, onClose, closeLabel = "Close", bottom, children, scroller }: { title: string; sub?: string; onClose: () => void; closeLabel?: string; bottom: React.ReactNode; children: React.ReactNode; scroller: React.RefObject<React.ComponentRef<typeof ScrollView> | null> }) {
  const inset = useSafeAreaInsets();
  const kb = useKeyboard();
  const [headH, setHeadH] = React.useState(inset.top + 64);
  const [footH, setFootH] = React.useState(80);
  React.useEffect(() => {
    const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [kb, footH, scroller]);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" indicatorStyle={color.scheme === "dark" ? "white" : "black"} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ paddingHorizontal: margin, paddingTop: headH + space.s, paddingBottom: footH + kb + space.l, gap: space.m }}>
        {children}
      </ScrollView>
      <View pointerEvents="box-none" onLayout={(e) => setHeadH(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: Math.max(inset.top, margin), paddingBottom: space.s }}>
        <LinearGradient pointerEvents="none" colors={[color.bg, bgAlpha(0.92), bgAlpha(0)]} locations={[0, 0.7, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: -space.xl }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: margin, minHeight: 48 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: color.green }}>
            <Headset size={20} color={color.onGreen} />
          </View>
          <View style={{ flex: 1 }}>
            <T s="headline" accessibilityRole="header" numberOfLines={1}>
              {title}
            </T>
            {sub ? (
              <T s="caption" c={color.text2} numberOfLines={1}>
                {sub}
              </T>
            ) : null}
          </View>
          <Circle icon={X} label={closeLabel} onPress={onClose} inCard />
        </View>
      </View>
      <View pointerEvents="box-none" onLayout={(e) => setFootH(Math.ceil(e.nativeEvent.layout.height))} style={{ position: "absolute", left: 0, right: 0, bottom: kb }}>
        <LinearGradient pointerEvents="none" colors={[bgAlpha(0), bgAlpha(0.92), color.bg]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: -space.xl, left: 0, right: 0, bottom: 0 }} />
        <View style={{ paddingHorizontal: margin, paddingTop: space.s, paddingBottom: kb ? space.s : Math.max(inset.bottom, margin) }}>{bottom}</View>
      </View>
    </View>
  );
}

/** One message: ours on the right in the accent, WayTara's on the left, with photos and files in it. */
export function Bubble({ me, text, at, files, who = "WayTara" }: { me: boolean; text: string; at?: number; files?: Shown[]; who?: string }) {
  return (
    <View accessible accessibilityLabel={`${me ? "You" : who}${at ? `, ${timeText(at)}` : ""}: ${text}${files?.length ? `, ${files.length} file${files.length > 1 ? "s" : ""}` : ""}`} style={{ alignSelf: me ? "flex-end" : "flex-start", maxWidth: "84%" }}>
      <View style={{ padding: files?.length && !text ? 4 : space.m, paddingHorizontal: files?.length && !text ? 4 : space.l, gap: space.s, borderRadius: 20, borderCurve: "continuous", borderBottomRightRadius: me ? 6 : 20, borderBottomLeftRadius: me ? 20 : 6, backgroundColor: me ? color.green : color.solid, borderWidth: me ? 0 : 0.5, borderColor: color.line }}>
        {files?.map((f) =>
          f.image ? (
            <Press key={f.url} label={`Open photo ${f.name}`} onPress={() => void Linking.openURL(f.url)}>
              <Image source={{ uri: f.url }} resizeMode="cover" style={{ width: 220, height: 160, borderRadius: 16 }} />
            </Press>
          ) : (
            <Press key={f.url} label={`Open file ${f.name}`} onPress={() => void Linking.openURL(f.url)}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.s, padding: space.s, borderRadius: 12, backgroundColor: me ? "rgba(0,0,0,0.12)" : color.fill }}>
                <FileText size={20} color={me ? color.onGreen : color.text} />
                <T s="footnote" numberOfLines={1} c={me ? color.onGreen : color.text} style={{ flexShrink: 1 }}>
                  {f.name}
                </T>
              </View>
            </Press>
          ),
        )}
        {text ? <T s="subhead" c={me ? color.onGreen : color.text}>{text}</T> : null}
      </View>
      {at ? (
        <T s="caption" c={color.text3} style={{ marginTop: 4, marginHorizontal: space.s, textAlign: me ? "right" : "left" }}>
          {me ? "" : `${who} · `}
          {timeText(at)}
        </T>
      ) : null}
    </View>
  );
}

/** Answers to choose from, under WayTara's question, like quick replies. */
export function Replies({ list, onPick }: { list: { key: string; title: string; icon?: LucideIcon }[]; onPick: (key: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s, maxWidth: "92%" }}>
      {list.map((x) => (
        <Press key={x.key} label={x.title} onPress={() => onPick(x.key)}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: space.l, borderRadius: 20, borderWidth: 1, borderColor: color.greenText, backgroundColor: color.greenFill }}>
            {x.icon ? <x.icon size={16} color={color.greenText} /> : null}
            <T s="footnote" c={color.greenText} style={{ fontFamily: "Poppins_600SemiBold" }}>
              {x.title}
            </T>
          </View>
        </Press>
      ))}
    </View>
  );
}

/** Photos from the gallery or the camera, or a PDF. */
async function pickFiles(from: "photos" | "camera" | "pdf"): Promise<Pick[]> {
  if (from === "pdf") {
    const r = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], multiple: true, copyToCacheDirectory: true });
    if (r.canceled) return [];
    return r.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? (a.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg") }));
  }
  if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    say("The camera is off for WayTara", "Turn it on in your phone's settings, under Apps, WayTara.");
    return [];
  }
  const open = from === "camera" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const r = await open({ mediaTypes: ["images"], allowsMultipleSelection: from === "photos", selectionLimit: 5, quality: 0.6 });
  if (r.canceled) return [];
  return r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `photo-${i + 1}.jpg`, type: a.mimeType ?? "image/jpeg" }));
}

/** Where a message is written: files to add, the words, and Send. */
export function Composer({ placeholder = "Message", busy, onSend, starter }: { placeholder?: string; busy?: boolean; onSend: (text: string, files: Pick[]) => Promise<boolean>; starter?: string }) {
  const [text, setText] = React.useState(starter ?? "");
  const [files, setFiles] = React.useState<Pick[]>([]);
  React.useEffect(() => {
    if (starter !== undefined) setText(starter);
  }, [starter]);
  const add = (from: "photos" | "camera" | "pdf") =>
    void pickFiles(from).then((x) => {
      if (x.length) setFiles((f) => [...f, ...x].slice(0, 5));
    });
  const ok = !busy && (text.trim().length > 0 || files.length > 0);
  return (
    <View style={{ gap: space.s }}>
      {files.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
          {files.map((f, i) => (
            <View key={`${f.uri}-${i}`} style={{ width: 64, height: 64, borderRadius: 12, overflow: "hidden", backgroundColor: color.fill, alignItems: "center", justifyContent: "center" }}>
              {f.type.startsWith("image/") ? <Image source={{ uri: f.uri }} style={{ width: 64, height: 64 }} /> : <FileText size={24} color={color.text} />}
              <Press label={`Remove ${f.name}`} onPress={() => setFiles((x) => x.filter((_, j) => j !== i))} style={{ position: "absolute", top: 2, right: 2 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: color.scrim }}>
                  <X size={13} color="#FFFFFF" />
                </View>
              </Press>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.s }}>
        <Circle
          icon={Paperclip}
          label="Add a photo or file"
          inCard
          onPress={() =>
            choose("Add to your message", [
              { text: "Photo from gallery", run: () => add("photos") },
              { text: "Take a photo", run: () => add("camera") },
              { text: "PDF or other file", run: () => add("pdf") },
            ])
          }
        />
        <View style={{ flex: 1, minHeight: size.tap, maxHeight: 140, justifyContent: "center", paddingHorizontal: space.l, borderRadius: 22, backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line }}>
          <TextInput
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            placeholderTextColor={color.text3}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={2000}
            style={{ color: color.text, fontFamily: "Poppins_400Regular", fontSize: 15, paddingVertical: 10 }}
          />
        </View>
        <Press
          label="Send"
          disabled={!ok}
          onPress={() =>
            void onSend(text.trim(), files).then((sent) => {
              if (!sent) return;
              setText("");
              setFiles([]);
            })
          }
        >
          <View style={{ width: size.tap, height: size.tap, borderRadius: size.tap / 2, alignItems: "center", justifyContent: "center", backgroundColor: ok ? color.green : color.fill }}>
            <ArrowUp size={20} strokeWidth={2.4} color={ok ? color.onGreen : color.text3} />
          </View>
        </Press>
      </View>
    </View>
  );
}

/** At the end of a chat: how was the help? Stars, a few words, Submit or Skip, like after a charge. */
export function RateChat({ onSubmit, onSkip, busy }: { onSubmit: (stars: number, text: string) => void; onSkip: () => void; busy?: boolean }) {
  const [stars, setStars] = React.useState(0);
  const [text, setText] = React.useState("");
  return (
    <View style={{ padding: pad, gap: space.m, borderRadius: radius.card, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 0.5, borderColor: color.line }}>
      <T s="headline" center>
        How was our help?
      </T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", justifyContent: "center", gap: space.s }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Press key={n} label={`${n} star${n > 1 ? "s" : ""}`} selected={stars === n} onPress={() => setStars(n)}>
            <View style={{ padding: 4 }}>
              <Star size={34} strokeWidth={1.6} color={color.amber} fill={stars >= n ? color.amber : "none"} />
            </View>
          </Press>
        ))}
      </View>
      {stars ? (
        <TextInput
          accessibilityLabel="Tell us more"
          placeholder="Tell us more (optional)"
          placeholderTextColor={color.text3}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={1000}
          style={{ minHeight: 64, color: color.text, fontFamily: "Poppins_400Regular", fontSize: 15, padding: space.m, borderRadius: radius.inner, backgroundColor: color.well, textAlignVertical: "top" }}
        />
      ) : null}
      <View style={{ flexDirection: "row", gap: space.m, marginHorizontal: space.l - pad }}>
        <Button title="Skip" quiet onPress={onSkip} style={{ flex: 1 }} />
        <Button title={busy ? "Sending" : "Submit"} disabled={!stars || busy} onPress={() => onSubmit(stars, text.trim())} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
