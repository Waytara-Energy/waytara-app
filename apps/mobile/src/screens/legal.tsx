import * as React from "react";
import { Linking, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Building2, FileText, Mail, Phone, ReceiptText, ShieldCheck, type LucideIcon } from "lucide-react-native";
import { CONTACT } from "@/data/contact";
import { DOCS, UPDATED, type DocKey } from "@/data/legal";
import { SERVER } from "@/data/live/on";
import { Button } from "@/ui/buttons";
import { Group, Page, Row } from "@/ui/page";
import { T } from "@/ui/text";
import { color, radius, space, type } from "@/ui/tokens";

export const LEGAL_KEYS = Object.keys(DOCS) as DocKey[];
const ICON: Record<DocKey, LucideIcon> = { terms: FileText, refunds: ReceiptText, privacy: ShieldCheck, owners: Building2 };
/** where to write about each text */
const MAIL: Record<DocKey, string> = { terms: CONTACT.email, refunds: CONTACT.billing, privacy: CONTACT.privacy, owners: CONTACT.partners };
const OVERALL = "_overall";

type Saved = { note: string; by?: string; at?: string };
type Notes = Record<string, Saved>;

/** The advisor's notes, read and saved with the review key from the link (supabase/migrations/…_legal_notes.sql). */
function useNotes(review: string | undefined) {
  const [notes, setNotes] = React.useState<Notes | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!review) return;
    if (!SERVER) return setProblem("Review boxes work only on charge.waytaraenergy.com.");
    void (async () => {
      const { server } = await import("@/data/server/client");
      const { data, error } = await server().rpc("legal_notes_read", { p_key: review });
      if (error) return setProblem(error.message || "The notes could not be loaded.");
      setNotes(Object.fromEntries(((data ?? []) as { doc: string; section: string; note: string; updated_by: string | null; updated_at: string }[]).map((n) => [`${n.doc}/${n.section}`, { note: n.note, by: n.updated_by ?? undefined, at: n.updated_at }])));
    })();
  }, [review]);
  const save = async (doc: DocKey, section: string, note: string): Promise<string | null> => {
    const { server } = await import("@/data/server/client");
    const { data, error } = await server().rpc("legal_note_save", { p_key: review, p_doc: doc, p_section: section, p_note: note });
    if (error) return error.message || "Not saved. Try again.";
    setNotes((x) => ({ ...x, [`${doc}/${section}`]: { note, at: String(data) } }));
    return null;
  };
  return { notes, problem, save };
}

/**
 * The legal texts as plain pages, open to anyone, signed in or not: to share, to link from the stores, and in the app. Laid out like the
 * delete-account page. With ?review=<key> (a link given to our legal advisor) each section has a box for advice, saved on the server, and
 * the end of the page one box for the whole text. id null: the list of texts.
 */
export function LegalView({ id, review }: { id: DocKey | null; review?: string }) {
  const router = useRouter();
  const d = id ? DOCS[id] : null;
  const { notes, problem, save } = useNotes(review);
  const q = review ? `?review=${encodeURIComponent(review)}` : "";
  const open = !!review && notes !== null;
  return (
    <Page title={d ? d.title : "Terms and policies"} back={id ? `/legal${q}` : "/"}>
      <T s="footnote" c={color.text2} style={{ marginHorizontal: space.l }}>
        {d ? `${d.sub}. Last updated ${UPDATED}.` : `The texts for the WayTara app and website. Last updated ${UPDATED}.`}
      </T>
      {review ? (
        <View style={{ marginHorizontal: space.l, padding: space.l, borderRadius: radius.inner, borderCurve: "continuous", backgroundColor: problem ? "rgba(248,113,113,0.12)" : "rgba(74,222,128,0.10)" }}>
          <T s="footnote" c={problem ? color.red : color.greenText}>
            {problem ?? (notes === null ? "Opening the review…" : d ? "Review: write your advice in the box under each section and press Save. The box at the end is for the whole text." : "Review: open a text to add your advice.")}
          </T>
        </View>
      ) : null}

      {d
        ? d.sections.map((x) => (
            <View key={x.h} style={{ paddingHorizontal: space.l, gap: space.s }}>
              <T s="headline" accessibilityRole="header">
                {x.h}
              </T>
              {x.p.map((p) => (
                <T key={p} s="subhead" c={color.text2} style={{ lineHeight: 22 }}>
                  {p}
                </T>
              ))}
              {open && id ? <NoteBox label={`Advice on ${x.h}`} saved={notes[`${id}/${x.h}`]} onSave={(t) => save(id, x.h, t)} /> : null}
            </View>
          ))
        : null}

      {open && id ? (
        <View style={{ paddingHorizontal: space.l, gap: space.s }}>
          <T s="headline" accessibilityRole="header">
            Overall advice on this text
          </T>
          <NoteBox label="Overall advice" tall saved={notes[`${id}/${OVERALL}`]} onSave={(t) => save(id, OVERALL, t)} />
        </View>
      ) : null}

      <Group title={d ? "Other texts" : undefined}>
        {LEGAL_KEYS.filter((k) => k !== id).map((k) => (
          <Row key={k} icon={ICON[k]} title={DOCS[k].title} sub={DOCS[k].sub} onPress={() => router.push(`/legal/${k}${q}`)} />
        ))}
      </Group>
      <Group>
        <Row icon={Mail} title="E-mail us" sub={id ? MAIL[id] : CONTACT.email} onPress={() => void Linking.openURL(`mailto:${id ? MAIL[id] : CONTACT.email}`)} />
        <Row icon={Phone} title="Call us" sub={`${CONTACT.phone}, ${CONTACT.hours}`} onPress={() => void Linking.openURL(CONTACT.phoneHref)} />
      </Group>
      <T s="footnote" c={color.text3} style={{ marginHorizontal: space.l }}>
        {`${CONTACT.company}, ${CONTACT.address}. Grievance Officer: ${CONTACT.grievance}`}
      </T>
    </Page>
  );
}

/** A box for the advisor's advice on one section, with Save and when it was last saved. */
function NoteBox({ label, saved, tall, onSave }: { label: string; saved?: Saved; tall?: boolean; onSave: (text: string) => Promise<string | null> }) {
  const [text, setText] = React.useState(saved?.note ?? "");
  const [last, setLast] = React.useState(saved?.note ?? "");
  const [state, setState] = React.useState<{ busy?: boolean; error?: string; at?: string }>({ at: saved?.at });
  const changed = text !== last;
  const when = state.at ? new Date(state.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;
  return (
    <View style={{ marginTop: space.xs, gap: space.s }}>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={8000}
        placeholder="Your advice on this section (optional)"
        placeholderTextColor={color.text3}
        accessibilityLabel={label}
        textAlignVertical="top"
        style={[type.subhead, { minHeight: tall ? 160 : 96, padding: space.m, borderRadius: radius.inner, borderCurve: "continuous", borderWidth: 1, borderColor: changed ? color.greenText : color.line, backgroundColor: color.solid, color: color.text }]}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <T s="caption" c={state.error ? color.red : color.text3} style={{ flex: 1 }}>
          {state.error ?? (changed ? "Not saved yet" : when ? `Saved ${when}` : "")}
        </T>
        <Button
          title={state.busy ? "Saving" : "Save"}
          quiet
          disabled={!changed || state.busy}
          onPress={() => {
            const t = text;
            setState((x) => ({ ...x, busy: true, error: undefined }));
            void onSave(t).then((error) => {
              if (error) return setState({ error });
              setLast(t);
              setState({ at: new Date().toISOString() });
            });
          }}
          style={{ minWidth: 110 }}
        />
      </View>
    </View>
  );
}
