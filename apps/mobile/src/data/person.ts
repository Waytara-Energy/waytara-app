/** Name and email are needed before charging or booking: the invoice goes to them. */
export const nameOk = (v: string) => v.trim().length > 1;
export const emailOk = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());

const MAILS = ["gmail.com", "yahoo.com", "outlook.com", "icloud.com", "hotmail.com"];
/** The rest of an address, to press instead of typing it: after "asha" asha@gmail.com and others, after "asha@o" only asha@outlook.com. */
export function emailHints(typed: string): string[] {
  const [, name, rest] = /^([^@\s]{2,})(?:@([^@\s]*))?$/.exec(typed.trim()) ?? [];
  if (!name) return [];
  return MAILS.filter((m) => m.startsWith((rest ?? "").toLowerCase()) && m !== rest).map((m) => `${name}@${m}`);
}
