"use client";

import { useRef, useState } from "react";
import { Spinner } from "./ui";

const THRESHOLD = 64;

/** Drag down from the top of the page to refresh, like a native feed. */
export function PullToRefresh({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: React.ReactNode }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);

  async function release() {
    const ready = pull >= THRESHOLD;
    startY.current = null;
    setDragging(false);
    if (!ready) return setPull(0);
    setBusy(true);
    setPull(THRESHOLD);
    try {
      await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, 600))]);
    } finally {
      setBusy(false);
      setPull(0);
    }
  }

  return (
    <div
      className="flex flex-1 flex-col"
      onTouchStart={(e) => {
        startY.current = window.scrollY <= 0 && !busy ? e.touches[0].clientY : null;
      }}
      onTouchMove={(e) => {
        if (startY.current === null) return;
        const dy = e.touches[0].clientY - startY.current;
        setPull(dy > 0 ? Math.min(dy * 0.5, THRESHOLD * 1.5) : 0);
        setDragging(dy > 0);
      }}
      onTouchEnd={release}
      onTouchCancel={() => {
        startY.current = null;
        setDragging(false);
        setPull(0);
      }}
    >
      <div
        className="flex items-end justify-center overflow-hidden text-xs font-bold text-zinc-500 transition-[height] duration-150"
        style={{ height: pull, transitionDuration: dragging ? "0ms" : "200ms" }}
        aria-hidden={pull === 0}
      >
        {pull > 8 && (
          <span className="flex items-center gap-2 pb-2">
            {busy ? <Spinner className="h-4 w-4" /> : null}
            {busy ? "Refreshing…" : pull >= THRESHOLD ? "Release to refresh" : "Pull to refresh"}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
