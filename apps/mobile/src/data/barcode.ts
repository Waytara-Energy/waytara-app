// Code 39, the plain barcode every scanner reads: each sign is five bars and four gaps, three of the nine are wide.
const SIGN: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn", A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn", "*": "nwnnwnwnn",
};

/** The widths of bars and gaps in turn, starting with a bar. For receipt numbers (0 to 9 and A to F); other signs are left out. */
export const code39 = (text: string): number[] =>
  [..."*", ...text.toUpperCase(), ..."*"]
    .filter((c) => SIGN[c])
    .flatMap((c, i) => [...(i ? [1] : []), ...[...SIGN[c]].map((w) => (w === "w" ? 3 : 1))]);
