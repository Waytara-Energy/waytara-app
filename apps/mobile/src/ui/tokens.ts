// The design system of the WayTara Charge app: dark, Liquid Glass, Poppins. Sizes are points.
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

export const color = {
  bg: "#000000",
  /** a card where glass is not possible (Reduce Transparency) */
  solid: "#111513",
  /** over the blur, where Apple's own glass is not there (Android, web, iOS before 26) */
  glass: "rgba(13,17,15,0.66)",
  glassEdge: "rgba(255,255,255,0.16)",
  /** a glass card on Android, which cannot blur: nearly solid */
  glassSolid: "rgba(17,21,19,0.96)",
  /** controls inside a card: plain, never glass on glass */
  fill: "rgba(255,255,255,0.10)",
  fillPressed: "rgba(255,255,255,0.18)",
  line: "rgba(255,255,255,0.14)",
  text: "#FFFFFF",
  text2: "#B9C4BE",
  text3: "#93A099",
  green: "#0B8C4C",
  greenTop: "#0F9A55",
  greenText: "#4ADE80",
  /** where the phone is, on the map */
  me: "#4C9BFF",
  amber: "#FBBF24",
  /** a charger in use: the soft warm yellow of a usage warning */
  inUse: "#E9B949",
  /** a charger under maintenance: orange, a step past in use */
  service: "#F59E0B",
  /** a charger out of service: red */
  fault: "#EF4444",
  red: "#FCA5A5",
  /** behind white text, for ending or removing something */
  danger: "#C62828",
} as const;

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
