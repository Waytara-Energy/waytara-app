import * as React from "react";
import { keep, kept } from "@/data/live/keep";
import type { Accent } from "./tokens";

// The accent the driver chose in the profile: the first green, or sage. Kept on this phone. Dark or light comes from the phone itself.

let accent: Accent = kept<Accent>("accent", "green") === "sage" ? "sage" : "green";
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const now = () => accent;

export function setAccent(a: Accent) {
  if (a === accent) return;
  accent = a;
  keep("accent", a);
  subs.forEach((f) => f());
}
export const useAccent = () => React.useSyncExternalStore(subscribe, now, now);
