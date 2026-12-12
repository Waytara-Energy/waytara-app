"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

// A sheet over the map that is dragged up and down by its handle (like a delivery app): three heights, the inside scrolls when it is all the
// way up. Tapping the handle moves it to the next height.

const HEIGHTS = [0.36, 0.62, 0.92];

export function BottomSheet({ children, start = 0, onHeight, raise = 0 }: { children: React.ReactNode; start?: 0 | 1 | 2; onHeight?: (px: number) => void; raise?: number }) {
  const [snap, setSnap] = React.useState<number>(start);
  // raise: a counter; each time it goes up the sheet rises to at least the middle height (e.g. to show the sign-in)
  const [raised, setRaised] = React.useState(raise);
  if (raise !== raised) {
    setRaised(raise);
    setSnap((s) => Math.max(s, 1));
  }
  const [drag, setDrag] = React.useState<number | null>(null);
  const from = React.useRef<{ y: number; h: number } | null>(null);
  const [vh, setVh] = React.useState(800);

  React.useEffect(() => {
    const set = () => setVh(window.innerHeight);
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  const height = drag ?? HEIGHTS[snap] * vh;
  React.useEffect(() => {
    onHeight?.(HEIGHTS[snap] * vh);
  }, [snap, vh, onHeight]);

  const down = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    from.current = { y: e.clientY, h: height };
  };
  const move = (e: React.PointerEvent) => {
    if (!from.current) return;
    setDrag(Math.min(vh * 0.95, Math.max(vh * 0.2, from.current.h + from.current.y - e.clientY)));
  };
  const up = (e: React.PointerEvent) => {
    if (!from.current) return;
    const moved = Math.abs(e.clientY - from.current.y);
    from.current = null;
    if (moved < 6) {
      setSnap((s) => (s + 1) % HEIGHTS.length);
      setDrag(null);
      return;
    }
    const h = drag ?? height;
    let best = 0;
    HEIGHTS.forEach((f, i) => {
      if (Math.abs(f * vh - h) < Math.abs(HEIGHTS[best] * vh - h)) best = i;
    });
    setSnap(best);
    setDrag(null);
  };

  return (
    <section
      className={cn(
        "absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-md flex-col rounded-t-[28px] bg-zinc-100 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] dark:bg-zinc-950",
        drag === null && "transition-[height] duration-300 ease-out",
      )}
      style={{ height }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label="Move the list up or down"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setSnap((s) => (s + 1) % HEIGHTS.length);
        }}
        className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center"
      >
        <span className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
    </section>
  );
}
