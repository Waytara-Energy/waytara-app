import * as React from "react";
import { done } from "./say";

/** Saves something and then goes on; says what went wrong and stays here when it did not work. A second press meanwhile does nothing. */
export function useSave() {
  const [busy, setBusy] = React.useState(false);
  const save = async (what: () => Promise<string | null>, next?: () => void, title?: string) => {
    if (busy) return;
    setBusy(true);
    const ok = await done(what(), title);
    setBusy(false);
    if (ok) next?.();
  };
  return [busy, save] as const;
}
