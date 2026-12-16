// The NFC card (or sticker) on a charger holds one web address: the charger's page in WayTara Charge, marked as a tap. Holding a phone to it opens
// the page in the browser, or the WayTara Charge app once that is installed. The same address works for the life of the charger.

export const CHARGE_ORIGIN = "https://charge.waytaraenergy.com";

/** The address to write on a charger's NFC card. */
export const chargerTapUrl = (equipmentId: string, origin: string = CHARGE_ORIGIN) => `${origin}/c/${equipmentId}?via=tap`;

/** Writing and reading cards in the browser: Chrome on Android only (Web NFC). No iPhone browser and no computer has it. */
interface Reader {
  write(message: { records: { recordType: "url"; data: string }[] }, options?: { signal?: AbortSignal; overwrite?: boolean }): Promise<void>;
  makeReadOnly?(options?: { signal?: AbortSignal }): Promise<void>;
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  onreading: ((e: { message: { records: { recordType: string; data?: DataView }[] } }) => void) | null;
  onreadingerror: (() => void) | null;
}
const reader = (): Reader => new (globalThis as unknown as { NDEFReader: new () => Reader }).NDEFReader();

export const canUseNfc = () => "NDEFReader" in globalThis;

/** Writes the address on the next card held to the phone. With `lock` the card can never be changed again; "written" means that part failed. */
export async function writeCard(url: string, lock: boolean, signal: AbortSignal): Promise<"done" | "written"> {
  const r = reader();
  await r.write({ records: [{ recordType: "url", data: url }] }, { signal });
  if (!lock) return "done";
  try {
    if (!r.makeReadOnly) return "written";
    await r.makeReadOnly({ signal });
    return "done";
  } catch {
    return "written";
  }
}

/** The web address on the next card held to the phone; null when there is none on it. */
export function readCard(signal: AbortSignal): Promise<string | null> {
  const r = reader();
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  return new Promise<string | null>((done, fail) => {
    signal.addEventListener("abort", () => fail(new DOMException("Stopped", "AbortError")), { once: true });
    r.onreading = (e) => {
      const rec = e.message.records.find((x) => x.recordType === "url" || x.recordType === "absolute-url");
      done(rec?.data ? new TextDecoder().decode(rec.data) : null);
    };
    r.onreadingerror = () => fail(new DOMException("Unreadable", "NetworkError"));
    r.scan({ signal: both }).catch(fail);
  }).finally(() => stop.abort());
}

/** What went wrong, in words; null when the person stopped it. */
export function nfcProblem(e: unknown): string | null {
  switch ((e as { name?: string } | null)?.name) {
    case "AbortError":
      return null;
    case "NotAllowedError":
      return "Chrome may not use NFC here. Allow NFC for this site in Chrome's site settings, then try again. A locked card cannot be written either.";
    case "NotReadableError":
      return "NFC is off. Switch it on in the phone's settings, then try again.";
    case "NotSupportedError":
      return "This phone or this card cannot be used. The card has to be an NTAG213, NTAG215 or NTAG216.";
    default:
      return "The card moved away or could not be used. Hold it still against the back of the phone and try again.";
  }
}

/** The result of a check: what the card opens, compared with the address it should hold. */
export function cardVerdict(found: string | null, want: string): { ok: boolean; text: string } {
  if (found === want) return { ok: true, text: "This card is right: it opens this charger." };
  if (!found) return { ok: false, text: "The card is empty. Write the link on it first." };
  const id = /\/c\/([0-9a-f-]{36})/i.exec(found)?.[1]?.toLowerCase();
  if (id && want.toLowerCase().includes(id)) return { ok: false, text: "The card opens this charger, but with an older link. Write it again so that tap to charge works." };
  if (id) return { ok: false, text: "This card belongs to another charger." };
  return { ok: false, text: `This card opens something else: ${found.slice(0, 80)}` };
}
