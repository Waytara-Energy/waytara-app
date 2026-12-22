import * as React from "react";
import { Linking, ScrollView, View } from "react-native";
import { Link } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CONTACT } from "@/data/contact";
import { CHECKED, DOCS, UPDATED, type DocKey } from "@/data/legal";
import { Logo } from "@/ui/header";
import { T } from "@/ui/text";
import { color, margin, radius, space, widest } from "@/ui/tokens";

export const LEGAL_KEYS = Object.keys(DOCS) as DocKey[];

/**
 * The legal texts as a plain web page, open to anyone, so they can be shared, linked from the stores and read by a lawyer. Laid out like
 * the website's legal pages: title, date, contents, sections, how to reach us, the other texts. null: only the list.
 */
export function LegalView({ id }: { id: DocKey | null }) {
  const inset = useSafeAreaInsets();
  const d = id ? DOCS[id] : null;
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const at = React.useRef<number[]>([]);
  return (
    <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: color.bg }} contentContainerStyle={{ paddingTop: Math.max(inset.top, margin) + space.s, paddingBottom: Math.max(inset.bottom, margin) + space.xxl, paddingHorizontal: margin }}>
      <View style={{ width: "100%", maxWidth: widest.page, alignSelf: "center" }}>
        <Link href="/" accessibilityLabel="WayTara home">
          <Logo />
        </Link>
        <T s="caption" c={color.greenText} style={{ marginTop: space.xxl, fontFamily: "Poppins_600SemiBold", letterSpacing: 1 }}>
          LEGAL
        </T>
        <T s="title2" accessibilityRole="header" style={{ marginTop: space.s, fontSize: 34, lineHeight: 42 }}>
          {d ? d.title : "Terms and policies"}
        </T>
        <T s="subhead" c={color.text2} style={{ marginTop: space.s }}>
          {d ? `${d.sub}. Last updated ${UPDATED}.` : `The texts for the WayTara app and website. Last updated ${UPDATED}.`}
        </T>
        {CHECKED ? null : (
          <View style={{ marginTop: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: "rgba(251,191,36,0.10)" }}>
            <T s="footnote" c={color.amber}>
              Draft for legal review. These texts may still change before they apply.
            </T>
          </View>
        )}

        {d ? (
          <>
            <Box>
              <T s="headline" style={{ marginBottom: space.s }}>
                Contents
              </T>
              {d.sections.map((x, i) => (
                <T key={x.h} s="subhead" c={color.greenText} onPress={() => scroll.current?.scrollTo({ y: (at.current[i] ?? 0) - space.l, animated: true })} style={{ paddingVertical: 4 }}>
                  {i + 1}. {x.h}
                </T>
              ))}
            </Box>
            {d.sections.map((x, i) => (
              <View key={x.h} onLayout={(e) => (at.current[i] = e.nativeEvent.layout.y)} style={{ marginTop: space.xxl, gap: space.m }}>
                <T s="title3" accessibilityRole="header">
                  {i + 1}. {x.h}
                </T>
                {x.p.map((p) => (
                  <T key={p} s="body" c={color.text2} style={{ lineHeight: 26 }}>
                    {p}
                  </T>
                ))}
              </View>
            ))}
          </>
        ) : null}

        <Box>
          <T s="headline" style={{ marginBottom: space.s }}>
            Contact us
          </T>
          <T s="subhead" c={color.text2}>
            {CONTACT.company}
          </T>
          <T s="subhead" c={color.text2}>
            {CONTACT.address}
          </T>
          <T s="subhead" c={color.greenText} onPress={() => void Linking.openURL(CONTACT.phoneHref)} style={{ marginTop: space.s }}>
            {CONTACT.phone} ({CONTACT.hours})
          </T>
          <T s="subhead" c={color.greenText} onPress={() => void Linking.openURL(CONTACT.emailHref)}>
            {CONTACT.email}
          </T>
          <T s="subhead" c={color.text2} style={{ marginTop: space.s }}>
            Grievance Officer: {CONTACT.grievance}
          </T>
        </Box>

        <T s="headline" style={{ marginTop: space.xxl, marginBottom: space.s }}>
          {d ? "Other texts" : "Texts"}
        </T>
        {LEGAL_KEYS.filter((k) => k !== id).map((k) => (
          <Link key={k} href={`/legal/${k}`} style={{ paddingVertical: space.s }}>
            <T s="body" c={color.greenText}>
              {DOCS[k].title}
            </T>
            <T s="footnote" c={color.text2}>
              {"  "}
              {DOCS[k].sub}
            </T>
          </Link>
        ))}
        <Link href="/delete-account" style={{ paddingVertical: space.s }}>
          <T s="body" c={color.greenText}>
            Delete your account
          </T>
        </Link>
      </View>
    </ScrollView>
  );
}

const Box = ({ children }: { children: React.ReactNode }) => <View style={{ marginTop: space.xl, padding: space.l, borderRadius: radius.inner + 4, borderCurve: "continuous", backgroundColor: color.solid, borderWidth: 1, borderColor: color.line }}>{children}</View>;
