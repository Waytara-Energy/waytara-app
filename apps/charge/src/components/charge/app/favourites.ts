"use client";

import * as React from "react";

// The driver's favourite chargers, kept on this phone (localStorage) for now; the heart on a charger card toggles one.

const KEY = "wt_fav_chargers";
const EVENT = "wt-fav-changed";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function useFavourites(): { favs: Set<string>; toggle: (id: string) => void } {
  const raw = React.useSyncExternalStore(subscribe, read, () => "");
  const favs = React.useMemo(() => new Set(raw.split(",").filter(Boolean)), [raw]);
  const toggle = React.useCallback((id: string) => {
    const s = new Set(read().split(",").filter(Boolean));
    if (s.has(id)) s.delete(id);
    else s.add(id);
    try {
      localStorage.setItem(KEY, [...s].join(","));
    } catch {
      // private mode: the heart just does not stay
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { favs, toggle };
}
