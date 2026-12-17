import { setZXingModuleOverrides } from "barcode-detector";

/** Browsers that cannot read QR codes themselves (iPhone) load a reader; it comes from our own server (put there by apps/charge/scripts/build-app.mjs). */
export function readerFromHere() {
  if (typeof window !== "undefined") setZXingModuleOverrides({ locateFile: (file: string, at: string) => (file.endsWith(".wasm") ? `/qr/${file}` : at + file) });
}
