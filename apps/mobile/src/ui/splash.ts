import * as SplashScreen from "expo-splash-screen";

// The splash screen stays until the fonts are loaded and the app lock has had its say: the fingerprint or face is asked over the splash, and the
// app is shown only after it (or at once, when there is no lock to ask). If something hangs, the splash goes after 15 seconds all the same.

const waiting = new Set(["fonts", "lock"]);
let gone = false;
const go = () => {
  if (gone) return;
  gone = true;
  void SplashScreen.hideAsync();
};
setTimeout(go, 15_000);

/** One of the things the splash waits for is done. */
export function splashReady(what: "fonts" | "lock") {
  waiting.delete(what);
  if (!waiting.size) go();
}
