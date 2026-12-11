"use client";

import * as React from "react";
import { ChevronsRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// The floating swipe button (phase 4): drag the knob to the end to pay or start. Grey with a slow heartbeat until the car is plugged in;
// green with a pulse once it can go. A keyboard or a tap on the knob of an enabled button works too (Enter), for accessibility.

export function SwipeButton({ text, ready, busy, onDone }: { text: string; ready: boolean; busy?: boolean; onDone: () => void }) {
  const track = React.useRef<HTMLDivElement>(null);
  const [x, setX] = React.useState(0);
  const from = React.useRef<number | null>(null);
  const knob = 48;
  const max = () => (track.current?.clientWidth ?? 300) - knob - 8;

  const down = (e: React.PointerEvent) => {
    if (!ready || busy) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    from.current = e.clientX - x;
  };
  const move = (e: React.PointerEvent) => {
    if (from.current === null) return;
    setX(Math.max(0, Math.min(max(), e.clientX - from.current)));
  };
  const up = () => {
    if (from.current === null) return;
    from.current = null;
    if (x >= max() * 0.85) {
      setX(max());
      onDone();
      setTimeout(() => setX(0), 1200);
    } else setX(0);
  };

  return (
    <div
      ref={track}
      className={cn(
        "relative h-16 w-full select-none overflow-hidden rounded-full p-1 shadow-lg",
        ready ? "bg-emerald-500 text-white" : "bg-zinc-300 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
        ready && !busy && x === 0 && "animate-[wt-pulse_2s_ease-in-out_infinite]",
      )}
    >
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-[15px] font-semibold" style={{ opacity: 1 - x / Math.max(1, max()) }}>
        {!ready ? <span className="mr-2 inline-block size-2 animate-[wt-beat_1.6s_ease-in-out_infinite] rounded-full bg-zinc-500" /> : null}
        {text}
      </span>
      <button
        type="button"
        aria-label={text}
        disabled={!ready || busy}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && ready && !busy) onDone();
        }}
        className={cn("relative z-10 flex size-14 touch-none items-center justify-center rounded-full bg-white text-emerald-600 shadow", !ready && "text-zinc-400", from.current === null && "transition-transform")}
        style={{ transform: `translateX(${x}px)` }}
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <ChevronsRight className="size-6" />}
      </button>
    </div>
  );
}
