"use client";

import type { Player } from "@/lib/types";
import { getAvatar } from "@/lib/avatars";

type ScoreboardProps = {
  players: Player[];
  currentDrawer: string | null;
  myId: string;
};

const RANK_BADGES = ["🥇", "🥈", "🥉"];

export default function Scoreboard({ players, currentDrawer, myId }: ScoreboardProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className="glass rounded-3xl p-4 h-full">
      <h3 className="mb-3 text-[10px] font-bold uppercase tracking-widest text-foreground/30">
        Scoreboard
      </h3>
      <ul className="flex flex-col gap-1.5">
        {sorted.map((p, i) => (
          <li
            key={p.id}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition-all ${
              p.id === myId
                ? "bg-accent/15 border border-accent/20"
                : "bg-surface-light/30"
            } ${p.id === currentDrawer ? "ring-1 ring-pink/30" : ""} ${p.connected ? "" : "opacity-40"}`}
          >
            <span className="w-5 text-center text-sm">
              {getAvatar(p.id)}
            </span>
            <span className="flex-1 truncate font-semibold">{p.name}</span>
            {i < 3 && <span className="text-[9px]">{RANK_BADGES[i]}</span>}
            {p.id === currentDrawer && (
              <span className="text-[10px]" title="Drawing">🎨</span>
            )}
            {p.hasGuessedCorrectly && p.id !== currentDrawer && (
              <span className="text-[10px]" title="Got it!">✅</span>
            )}
            <span className="font-mono text-[10px] font-black text-accent-light w-8 text-right">
              {p.score}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One-line scoreboard for screens without room for the sidebar */
export function ScoreStrip({ players, currentDrawer, myId }: ScoreboardProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <ul className="flex gap-1.5 overflow-x-auto scrollbar-none" aria-label="Scores">
      {sorted.map((p) => (
        <li
          key={p.id}
          className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
            p.id === myId ? "border border-accent/30 bg-accent/15" : "bg-surface-light/50"
          } ${p.id === currentDrawer ? "ring-1 ring-pink/40" : ""} ${p.connected ? "" : "opacity-40"}`}
        >
          <span>{getAvatar(p.id)}</span>
          <span className="max-w-20 truncate font-semibold">{p.name}</span>
          {p.id === currentDrawer && <span title="Drawing">🎨</span>}
          {p.hasGuessedCorrectly && p.id !== currentDrawer && <span title="Got it!">✅</span>}
          <span className="font-mono font-black text-accent-light">{p.score}</span>
        </li>
      ))}
    </ul>
  );
}
