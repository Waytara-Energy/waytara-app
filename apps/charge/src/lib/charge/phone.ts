/** "98765 43210" or "+91 98765 43210" → "+919876543210" (Indian numbers; another country with its + code). */
export function e164(raw: string): string | null {
  const t = raw.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(t)) return t;
  const d = t.replace(/^0+/, "");
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return `+${d}`;
  return null;
}

/** "+919876543210" → "+91 98765 43210" */
export function phoneText(p: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(p);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
}
