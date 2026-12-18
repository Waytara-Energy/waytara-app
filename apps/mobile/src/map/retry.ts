import type * as ml from "maplibre-gl";

/** Wait this long before asking for the map again: sooner at first, never longer than 15 seconds. */
export const waitMs = (tries: number) => Math.min(15_000, 1000 * 2 ** tries);

/** No answer at all (no internet, the phone just woke up), or the map service is busy: worth asking again. "Not there" is not. */
export function worthRetrying(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status !== "number" || status === 0 || status === 429 || status >= 500;
}

/**
 * The map library asks for the map's data once; when that fails it stays black for good. This asks again until it comes, at once when the phone is back online.
 * `onWaiting` says whether the person should be told: after the second failure, until a piece of the map arrives.
 */
export function keepTrying(m: ml.Map, source: string, url: string, onWaiting: (waiting: boolean) => void): () => void {
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const again = () => {
    clearTimeout(timer);
    timer = undefined;
    const s = m.getSource(source) as ml.VectorTileSource | undefined;
    if (!s) return;
    if (s.tiles) m.refreshTiles(source);
    else s.setUrl(url);
  };
  // (listening for the error also keeps it off the app's red error screen)
  const failed = (e: { error?: unknown }) => {
    if (!worthRetrying(e.error)) return console.warn("map:", e.error);
    if (timer) return;
    timer = setTimeout(again, waitMs(tries));
    if (++tries >= 2) onWaiting(true);
  };
  const came = (e: { sourceId?: string; tile?: unknown }) => {
    if (e.sourceId !== source || !e.tile || tries === 0) return;
    tries = 0;
    onWaiting(false);
  };
  const online = () => {
    if (tries > 0) again();
  };
  m.on("error", failed);
  m.on("sourcedata", came);
  window.addEventListener("online", online);
  return () => {
    clearTimeout(timer);
    m.off("error", failed);
    m.off("sourcedata", came);
    window.removeEventListener("online", online);
  };
}
