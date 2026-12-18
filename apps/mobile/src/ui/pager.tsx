import * as React from "react";
import { ScrollView, View } from "react-native";
import { haptic } from "./haptics";

/**
 * Pages next to each other, moved by a swipe or by changing `at`. The pages around the one that is shown are already drawn, so the next one slides in
 * ready and nothing fades or jumps. `height`: pages as high as this, otherwise as high as the highest.
 */
export function Pager({ count, at, onAt, width, height, children }: { count: number; at: number; onAt: (i: number) => void; width: number; height?: number; children: (i: number) => React.ReactNode }) {
  const view = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const seen = React.useRef(at);
  /** sliding there by itself: the pages it passes are not chosen */
  const way = React.useRef<number | null>(null);
  const [start] = React.useState({ x: at * width, y: 0 });
  // not every platform takes the first offset from contentOffset, so it is set once the pages are laid out
  const placed = React.useRef(false);
  React.useEffect(() => {
    if (seen.current === at) return;
    // to a neighbour it slides; further away (picked in search) it jumps, so it does not stop at the pages in between
    const near = Math.abs(seen.current - at) === 1;
    seen.current = at;
    way.current = near ? at : null;
    view.current?.scrollTo({ x: at * width, animated: near });
  }, [at, width]);
  return (
    <ScrollView
      ref={view}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      contentOffset={start}
      onContentSizeChange={() => {
        if (placed.current) return;
        placed.current = true;
        view.current?.scrollTo({ x: seen.current * width, animated: false });
      }}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => {
        way.current = null;
      }}
      onScroll={(e) => {
        const x = e.nativeEvent.contentOffset.x;
        const i = Math.round(x / width);
        const there = Math.abs(x - i * width) < width * 0.12;
        if (way.current !== null) {
          if (there && i === way.current) way.current = null;
          return;
        }
        if (i === seen.current || i < 0 || i >= count || !there) return;
        seen.current = i;
        haptic.pick();
        onAt(i);
      }}
      style={height ? { height } : undefined}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width, height }}>
          {(height === undefined && count <= 12) || Math.abs(i - at) < 3 ? children(i) : null}
        </View>
      ))}
    </ScrollView>
  );
}
