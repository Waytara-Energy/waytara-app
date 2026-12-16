import { afterEach, describe, expect, it, vi } from "vitest";
import { cardVerdict, chargerTapUrl, nfcProblem, readCard, writeCard } from "./tap";

const A = "b63f7d02-0000-4000-8000-620f4e943930";
const B = "6a27a6ba-0000-4000-8000-7f2c9d90e127";
const url = chargerTapUrl(A);
const g = globalThis as unknown as { NDEFReader?: unknown };
afterEach(() => void delete g.NDEFReader);

describe("the NFC card", () => {
  it("holds the charger's address, small enough for the smallest card (144 bytes)", () => {
    expect(url).toBe(`https://charge.waytaraenergy.com/c/${A}?via=tap`);
    expect(url.length).toBeLessThan(130);
    expect(chargerTapUrl(A, "http://localhost:3002")).toMatch(/^http:\/\/localhost:3002\/c\//);
  });

  it("says what a card is", () => {
    expect(cardVerdict(url, url).ok).toBe(true);
    expect(cardVerdict(null, url).text).toContain("empty");
    expect(cardVerdict(url.replace("?via=tap", ""), url)).toMatchObject({ ok: false, text: expect.stringContaining("older link") });
    expect(cardVerdict(chargerTapUrl(B), url).text).toContain("another charger");
    expect(cardVerdict("https://example.com/x", url).text).toContain("example.com");
  });

  it("writes, locks only when asked, and says when locking failed", async () => {
    const write = vi.fn(async () => undefined);
    const makeReadOnly = vi.fn(async () => undefined);
    g.NDEFReader = class {
      write = write;
      makeReadOnly = makeReadOnly;
    };
    const { signal } = new AbortController();
    expect(await writeCard(url, false, signal)).toBe("done");
    expect(write).toHaveBeenCalledWith({ records: [{ recordType: "url", data: url }] }, { signal });
    expect(makeReadOnly).not.toHaveBeenCalled();
    expect(await writeCard(url, true, signal)).toBe("done");
    makeReadOnly.mockRejectedValueOnce(new Error("gone"));
    expect(await writeCard(url, true, signal)).toBe("written");
  });

  it("reads the address back, and can be stopped", async () => {
    class Fake {
      onreading: ((e: unknown) => void) | null = null;
      async scan() {
        setTimeout(() => this.onreading?.({ message: { records: [{ recordType: "url", data: new DataView(new TextEncoder().encode(url).buffer) }] } }));
      }
    }
    g.NDEFReader = Fake;
    expect(await readCard(new AbortController().signal)).toBe(url);
    g.NDEFReader = class {
      async scan() {}
    };
    const c = new AbortController();
    const waiting = readCard(c.signal);
    c.abort();
    const e = await waiting.catch((x: unknown) => x);
    expect(nfcProblem(e)).toBeNull();
    expect(nfcProblem(new DOMException("", "NotReadableError"))).toContain("NFC is off");
  });
});
