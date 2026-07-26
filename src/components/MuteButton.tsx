"use client";

import { useSyncExternalStore } from "react";
import { isMuted, setMuted, subscribeMuted } from "@/lib/sounds";

export default function MuteButton({ className = "" }: { className?: string }) {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  const label = muted ? "Turn sounds on" : "Mute sounds";

  return (
    <button
      onClick={() => setMuted(!muted)}
      aria-label={label}
      title={label}
      className={`rounded-lg bg-surface-lighter/60 px-2 py-1 text-xs transition-all hover:bg-surface-lighter active:scale-90 ${className}`}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
