import * as React from "react";
import { useLiveAccount } from "./live/store";
import { LIVE } from "./live/on";
import { useSampleAccount } from "./sample";

export * from "./account";

/** What the screens can read and do; the sample account and the real one both have all of it. */
export type Account = ReturnType<typeof useSampleAccount>;

// chosen when the app is built, so it is the same hook for as long as the app runs
const useAccount: () => Account = LIVE ? useLiveAccount : useSampleAccount;

const Store = React.createContext<Account | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return <Store.Provider value={useAccount()}>{children}</Store.Provider>;
}
export function useStore() {
  const s = React.useContext(Store);
  if (!s) throw new Error("StoreProvider is missing");
  return s;
}
