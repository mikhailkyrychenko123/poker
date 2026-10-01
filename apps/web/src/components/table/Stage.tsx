"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Renders children on a fixed-size design canvas scaled to fit the available space. */
export function Stage({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      setScale(Math.min(box.width / width, box.height / height));
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <div ref={ref} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
      <div
        className="relative shrink-0"
        style={{
          width,
          height,
          transform: `scale(${scale ?? 1})`,
          visibility: scale ? "visible" : "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}
