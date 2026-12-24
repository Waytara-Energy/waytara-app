import { ask } from "./dialog";
import { haptic } from "./haptics";

// Every message is the app's own card at the bottom (ui/dialog), never the phone's box.

/** A message with one button. */
export function say(title: string, text?: string) {
  ask({ title, text, ways: [{ text: "OK", kind: "go" }] });
}

/** Waits for something to be saved: true, or it says what went wrong. Nothing is said when the driver called it off. */
export async function done(what: Promise<string | null>, title = "That did not work"): Promise<boolean> {
  const wrong = await what;
  if (wrong) {
    haptic.bad();
    ask({ title, text: wrong, tone: "warn", ways: [{ text: "OK", kind: "go" }] });
  }
  return wrong === null;
}

/** Says what is wrong, with a button that helps. */
export function offer(title: string, text: string, action: string, run: () => void) {
  ask({ title, text, tone: "warn", ways: [{ text: "Not now", kind: "cancel" }, { text: action, kind: "go", run }] });
}

/** Asks before something that cannot be taken back. */
export function sure(title: string, text: string, action: string, run: () => void) {
  ask({ title, text, tone: "danger", ways: [{ text: "Cancel", kind: "cancel" }, { text: action, kind: "danger", run }] });
}

/** Lets the driver choose one of a few ways, one button each. */
export function choose(title: string, ways: { text: string; run: () => void }[]) {
  ask({ title, ways: [...ways.map((w) => ({ text: w.text, kind: "go" as const, run: w.run })), { text: "Cancel", kind: "cancel" }] });
}
