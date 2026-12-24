// The last charger list, kept in this browser: the map shows it at once, and the fresh list replaces it a moment later.
const KEY = "wt-app-last-chargers";
export function readList<T>(): T | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
}
export function saveList(value: unknown) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // too big or no storage: it is read from the server next time
  }
}
export function dropList() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // no storage
  }
}
