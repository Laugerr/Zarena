"use client";

import { REACTIONS, type Reaction } from "@/lib/types";

export type FloatingReaction = {
  id: number;
  emoji: Reaction;
  name: string;
  /** Horizontal position, in % of the layer */
  x: number;
};

/** One tap sends an emoji to everyone */
export function ReactionBar({ onReact, className = "" }: { onReact: (emoji: Reaction) => void; className?: string }) {
  return (
    <div className={`glass flex shrink-0 items-center justify-center gap-0.5 rounded-2xl px-2 py-1 ${className}`}>
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          onClick={() => onReact(emoji)}
          aria-label={`React with ${emoji}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xl transition-all hover:scale-125 hover:bg-surface-lighter active:scale-90"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

/** Emojis rising over whatever this layer covers; clicks go through it */
export function FloatingReactions({ items, onDone }: { items: FloatingReaction[]; onDone: (id: number) => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden [container-type:size]">
      {items.map((r) => (
        <div
          key={r.id}
          onAnimationEnd={() => onDone(r.id)}
          className="animate-float-up absolute bottom-0 flex flex-col items-center"
          style={{ left: `${r.x}%` }}
        >
          <span className="text-4xl drop-shadow-lg">{r.emoji}</span>
          <span className="max-w-24 truncate rounded-lg bg-surface/80 px-1.5 text-[10px] font-bold text-white/80">
            {r.name}
          </span>
        </div>
      ))}
    </div>
  );
}
