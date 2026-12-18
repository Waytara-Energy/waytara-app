import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepTrying, waitMs, worthRetrying } from "./retry";

const URL_ = "https://map.test/planet";
function pretendMap() {
  const on: Record<string, (e: never) => void> = {};
  const source = { tiles: undefined as string[] | undefined, setUrl: vi.fn() };
  return { on, source, refreshTiles: vi.fn(), m: { on: (n: string, f: (e: never) => void) => void (on[n] = f), off: (n: string) => void delete on[n], getSource: () => source, refreshTiles: vi.fn() } };
}
let online: (() => void) | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { addEventListener: (_: string, f: () => void) => void (online = f), removeEventListener: () => void (online = undefined) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("no answer is asked again, not found is not", () => {
  expect(worthRetrying({ status: 0 })).toBe(true);
  expect(worthRetrying(new TypeError("Load failed"))).toBe(true);
  expect(worthRetrying({ status: 503 })).toBe(true);
  expect(worthRetrying({ status: 404 })).toBe(false);
  expect([0, 1, 2, 3, 4, 9].map(waitMs)).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
});

it("asks for the map again until it comes, and says so from the second failure", () => {
  const { on, source, m } = pretendMap();
  const told = vi.fn();
  const stop = keepTrying(m as never, "t", URL_, told);
  on.error({ error: { status: 0 } } as never);
  expect(told).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(source.setUrl).toHaveBeenCalledExactlyOnceWith(URL_);
  on.error({ error: { status: 0 } } as never);
  expect(told).toHaveBeenLastCalledWith(true);
  online!(); // back online: at once, not after the wait
  expect(source.setUrl).toHaveBeenCalledTimes(2);
  source.tiles = ["x"];
  on.sourcedata({ sourceId: "t", tile: {} } as never);
  expect(told).toHaveBeenLastCalledWith(false);
  vi.advanceTimersByTime(60_000);
  expect(source.setUrl).toHaveBeenCalledTimes(2);
  stop();
  expect(on.error).toBeUndefined();
});

it("many pieces failing together are asked for once", () => {
  const { on, source, m } = pretendMap();
  source.tiles = ["x"];
  keepTrying(m as never, "t", URL_, vi.fn());
  for (let i = 0; i < 12; i++) on.error({ error: { status: 0 } } as never);
  vi.advanceTimersByTime(1000);
  expect(m.refreshTiles).toHaveBeenCalledTimes(1);
});
