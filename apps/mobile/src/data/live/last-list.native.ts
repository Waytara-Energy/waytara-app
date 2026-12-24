import { File, Paths } from "expo-file-system";

// The last charger list, kept in the app's cache folder: the map shows it the moment the app opens, and the fresh list replaces it a
// moment later. It holds only what the map showed (no payments, no phone numbers); it is dropped when somebody signs out.

const file = () => new File(Paths.cache, "last-chargers.json");

export function readList<T>(): T | null {
  try {
    const f = file();
    return f.exists ? (JSON.parse(f.textSync()) as T) : null;
  } catch {
    return null;
  }
}
export function saveList(value: unknown) {
  try {
    const f = file();
    if (!f.exists) f.create();
    void f.write(JSON.stringify(value));
  } catch {
    // not kept this time: the next list tries again
  }
}
export function dropList() {
  try {
    const f = file();
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}
