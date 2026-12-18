// Small things that stay in this browser: favourites, the car that was chosen last, what was explained already.

const KEY = "wt-app-";
export function kept<T>(name: string, none: T): T {
  try {
    const v = window.localStorage.getItem(KEY + name);
    return v === null ? none : (JSON.parse(v) as T);
  } catch {
    return none;
  }
}
export function keep(name: string, value: unknown) {
  try {
    window.localStorage.setItem(KEY + name, JSON.stringify(value));
  } catch {
    // a private window without storage: it is forgotten when the page closes
  }
}
