// The design system of the WayTara Charge app: dark or light as the phone is, Liquid Glass, Poppins. Sizes are points.
// From Apple's Human Interface Guidelines: the text styles (size / leading), 44 pt tap targets, 12 pt around buttons, 4.5:1 contrast for text.
// Apple gives no fixed numbers for margins and corners, only the rule that nested corners share a centre: inner radius = outer radius - the gap.

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

/** The gap between a glass card and the edge of the screen. */
export const margin = 16;
/** The gap between the card over the map and the edge of the screen: closer than a page, so the card is wide. */
export const edge = 10;
/** On a wide screen (a computer, a tablet) the card and the pages do not get wider than this. */
export const widest = { card: 480, page: 720 } as const;
/** Inside a glass card. */
export const pad = 24;

export const radius = {
  /** a glass card */
  card: 40,
  /** what sits in a card, next to its edge: 40 - 24 */
  inner: 16,
  pill: 999,
} as const;

export const size = { tap: 44, circle: 48, button: 52, field: 52 } as const;

/** Dark or light, as the phone is set; and the app's accent: the first green, or sage (#76B19F). */
export type Scheme = "dark" | "light";
export type Accent = "green" | "sage";

/** The accent for each look: the button's gradient (top, bottom), the text on it, the accent as text and icons, and a soft tint behind it. */
const ACCENTS: Record<Accent, Record<Scheme, { top: string; bottom: string; on: string; text: string; tint: string }>> = {
  green: {
    dark: { top: "#0F9A55", bottom: "#0B8C4C", on: "#FFFFFF", text: "#4ADE80", tint: "rgba(74,222,128,0.14)" },
    light: { top: "#12A15A", bottom: "#0B8C4C", on: "#FFFFFF", text: "#0A7A42", tint: "rgba(11,140,76,0.10)" },
  },
  // #76B19F is light: dark text goes on it. Its gradient runs into the dark of the dark look, or lifts toward the light of the light one.
  sage: {
    dark: { top: "#86BFAD", bottom: "#5E9886", on: "#071410", text: "#8FD3BE", tint: "rgba(118,177,159,0.18)" },
    light: { top: "#8DC6B4", bottom: "#76B19F", on: "#071410", text: "#33705E", tint: "rgba(118,177,159,0.20)" },
  },
};

function paletteOf(scheme: Scheme, accent: Accent) {
  const a = ACCENTS[accent][scheme];
  const dark = scheme === "dark";
  return {
    scheme,
    bg: dark ? "#000000" : "#F2F4F3",
    /** a card where glass is not possible (Reduce Transparency) */
    solid: dark ? "#111513" : "#FFFFFF",
    /** over the blur, where Apple's own glass is not there (Android, web, iOS before 26) */
    glass: dark ? "rgba(13,17,15,0.66)" : "rgba(255,255,255,0.72)",
    glassEdge: dark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.08)",
    /** a glass card on Android, which cannot blur: nearly solid */
    glassSolid: dark ? "rgba(17,21,19,0.96)" : "rgba(255,255,255,0.97)",
    /** controls inside a card: plain, never glass on glass */
    fill: dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.05)",
    fillPressed: dark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.10)",
    /** a box inside a card, quieter than a control */
    well: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
    line: dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.10)",
    text: dark ? "#FFFFFF" : "#0B1410",
    text2: dark ? "#B9C4BE" : "#46524C",
    text3: dark ? "#93A099" : "#5E6A64",
    /** the accent: a button's gradient, bottom and top */
    green: a.bottom,
    greenTop: a.top,
    /** text and icons on an accent button */
    onGreen: a.on,
    /** the accent as text and icons */
    greenText: a.text,
    /** a soft accent behind a chip or a chosen row */
    greenFill: a.tint,
    /** where the phone is, on the map */
    me: dark ? "#4C9BFF" : "#2F7FE6",
    amber: dark ? "#FBBF24" : "#8F5400",
    amberFill: dark ? "rgba(251,191,36,0.12)" : "rgba(178,106,0,0.10)",
    /** a charger in use: the warm amber of a usage warning */
    inUse: "#E9B949",
    /** a charger under maintenance: blue, as status pages show planned maintenance; clearly not in use (amber) or offline (grey) */
    service: "#5B9BF0",
    /** a charger out of service: red */
    fault: "#EF4444",
    red: dark ? "#FCA5A5" : "#B42318",
    redFill: dark ? "rgba(252,165,165,0.12)" : "rgba(180,35,24,0.08)",
    /** behind white text, for ending or removing something */
    danger: "#C62828",
    /** a dark veil over a photo or the map, in both looks */
    scrim: "rgba(0,0,0,0.55)",
    /** the thin lit edge of a button */
    buttonEdge: dark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.06)",
    /** the tint in Apple's glass, and the blur's own look */
    glassTint: dark ? "rgba(8,12,10,0.55)" : "rgba(255,255,255,0.40)",
    /** the empty ring of a choice not taken */
    ring: dark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.28)",
    /** text on a white sheet (a receipt, a QR code): always dark */
    paperInk: "#16201B",
  };
}
export type Palette = ReturnType<typeof paletteOf>;

/** The colours now. The root (app/_layout) sets them before anything draws, and draws everything again when the look changes. */
export const color: Palette = paletteOf("dark", "green");
export const theme = { scheme: "dark" as Scheme, accent: "green" as Accent };
export function setTheme(scheme: Scheme, accent: Accent) {
  if (theme.scheme === scheme && theme.accent === accent) return;
  Object.assign(color, paletteOf(scheme, accent));
  theme.scheme = scheme;
  theme.accent = accent;
}
/** The page's own background, see-through by `a` (0-1): for fades over the map or a photo. */
export const bgAlpha = (a: number) => (theme.scheme === "dark" ? `rgba(0,0,0,${a})` : `rgba(242,244,243,${a})`);
/** The two accents, for the choice in the profile: the button's colours in this look. */
export const accentSwatch = (a: Accent) => ACCENTS[a][theme.scheme];

/** Apple's text styles at the default size, set in Poppins. */
export const type = {
  hero: { fontSize: 64, lineHeight: 76, fontFamily: "Poppins_700Bold" },
  title2: { fontSize: 22, lineHeight: 28, fontFamily: "Poppins_600SemiBold" },
  title3: { fontSize: 20, lineHeight: 25, fontFamily: "Poppins_600SemiBold" },
  headline: { fontSize: 17, lineHeight: 22, fontFamily: "Poppins_600SemiBold" },
  body: { fontSize: 17, lineHeight: 22, fontFamily: "Poppins_400Regular" },
  subhead: { fontSize: 15, lineHeight: 20, fontFamily: "Poppins_400Regular" },
  footnote: { fontSize: 13, lineHeight: 18, fontFamily: "Poppins_400Regular" },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: "Poppins_500Medium" },
} as const;
export type TypeStyle = keyof typeof type;

/** Springs the way iOS moves: no bounce for things that change place, a little for what a finger pressed. */
export const spring = {
  move: { duration: 480, dampingRatio: 1 },
  press: { duration: 260, dampingRatio: 0.72 },
} as const;
