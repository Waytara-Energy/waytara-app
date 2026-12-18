/** False when it was called off before the time was over. */
export const wait = (ms: number, off?: AbortSignal) =>
  new Promise<boolean>((done) => {
    if (off?.aborted) return done(false);
    const t = setTimeout(() => done(true), ms);
    off?.addEventListener("abort", () => {
      clearTimeout(t);
      done(false);
    });
  });
