"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Player, Reaction, Stroke, TurnBonus } from "@/lib/types";
import { drawStroke } from "@/lib/canvas";
import { getAvatar } from "@/lib/avatars";
import { bonusLabel } from "@/lib/bonuses";
import MuteButton from "@/components/MuteButton";
import { FloatingReactions, ReactionBar, type FloatingReaction } from "@/components/Reactions";

type DrawRoundEndProps = {
  word: string;
  players: Player[];
  prevScores: Record<string, number>;
  bonuses: Record<string, TurnBonus[]>;
  myId: string;
  countdown: number;
  round: number;
  totalRounds: number;
  strokes: Stroke[];
  reactions: FloatingReaction[];
  onReact: (emoji: Reaction) => void;
  onReactionDone: (id: number) => void;
};

/** Replays the drawing stroke by stroke, as a short timelapse */
function TimelapseCanvas({ strokes }: { strokes: Stroke[] }) {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0); // bump to replay

  useEffect(() => {
    const base = baseRef.current?.getContext("2d");
    const live = liveRef.current?.getContext("2d");
    if (!base || !live) return;

    base.fillStyle = "#ffffff";
    base.fillRect(0, 0, base.canvas.width, base.canvas.height);
    live.clearRect(0, 0, live.canvas.width, live.canvas.height);

    // Each stroke takes time in proportion to its points; fills count as a short pause
    const weights = strokes.map((s) => (s.fill ? 12 : Math.max(1, s.points.length)));
    const total = weights.reduce((a, b) => a + b, 0);
    const duration = Math.min(3000, Math.max(1200, total * 8));

    let done = 0; // strokes fully drawn on the base canvas
    let doneWeight = 0;
    let frame = 0;
    const startedAt = performance.now();

    function tick(now: number) {
      const target = Math.min(1, (now - startedAt) / duration) * total;
      while (done < strokes.length && doneWeight + weights[done] <= target) {
        drawStroke(base!, strokes[done]);
        doneWeight += weights[done];
        done++;
      }
      live!.clearRect(0, 0, live!.canvas.width, live!.canvas.height);
      if (done < strokes.length && !strokes[done].fill) {
        const s = strokes[done];
        const count = Math.floor(((target - doneWeight) / weights[done]) * s.points.length);
        if (count > 0) drawStroke(live!, { ...s, points: s.points.slice(0, count) });
      }
      if (done < strokes.length) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [strokes, run]);

  return (
    <div className="relative w-full h-full">
      <canvas ref={baseRef} width={800} height={600} className="w-full h-full rounded-2xl" />
      <canvas
        ref={liveRef}
        width={800}
        height={600}
        className="pointer-events-none absolute inset-0 w-full h-full rounded-2xl"
      />
      <button
        onClick={() => setRun((r) => r + 1)}
        className="absolute bottom-2 right-2 rounded-xl bg-surface/80 px-2.5 py-1 text-[11px] font-bold text-white/80 backdrop-blur transition-all hover:bg-accent hover:text-white active:scale-90"
      >
        🔁 Replay
      </button>
    </div>
  );
}

export default function DrawRoundEnd({
  word,
  players,
  prevScores,
  bonuses,
  myId,
  countdown,
  round,
  totalRounds,
  strokes,
  reactions,
  onReact,
  onReactionDone,
}: DrawRoundEndProps) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  // Previous rankings (by old scores)
  const prevRankMap: Record<string, number> = {};
  [...players]
    .map((p) => ({ id: p.id, score: prevScores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .forEach((p, i) => { prevRankMap[p.id] = i; });

  const isLastRound = round >= totalRounds;

  return (
    <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center-safe gap-4 sm:gap-6 bg-dots overflow-y-auto px-4 pt-12 pb-6 *:shrink-0">
      {/* Home button */}
      <Link
        href="/"
        className="absolute top-3 left-3 rounded-xl bg-surface-light/70 border border-surface-lighter/40 px-3 py-1.5 text-xs font-bold text-foreground/40 hover:text-foreground/70 hover:bg-surface-lighter transition-all"
      >
        ← Home
      </Link>
      <MuteButton className="absolute top-3 right-3 z-10" />

      {/* Title */}
      <div className="text-center animate-slide-up">
        <div className="text-4xl sm:text-5xl mb-2 animate-wiggle">⏰</div>
        <h2 className="text-2xl sm:text-3xl font-black">Round {round} Over!</h2>
      </div>

      {/* Word reveal */}
      <div
        className="animate-slide-up flex flex-col items-center gap-1.5"
        style={{ animationDelay: "100ms" }}
      >
        <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/30">
          The word was
        </span>
        <span className="rounded-2xl bg-warning/20 border border-warning/30 px-6 py-3 text-3xl sm:text-4xl font-black text-warning glow-purple">
          {word}
        </span>
      </div>

      {/* Drawing + results: stacked on phones, side by side when there is width to spare */}
      <div className="flex w-full max-w-sm flex-col items-center gap-4 sm:gap-6 lg:max-w-3xl lg:flex-row lg:items-start short-land:max-w-2xl short-land:flex-row short-land:items-start">
      {/* Canvas preview + reactions */}
      {strokes.length > 0 && (
        <div
          className="animate-slide-up flex w-full max-w-xs shrink-0 flex-col items-center gap-2 sm:max-w-sm lg:max-w-none lg:flex-1 short-land:max-w-none short-land:flex-1"
          style={{ animationDelay: "120ms" }}
        >
          <div className="relative aspect-[4/3] w-full glass rounded-2xl overflow-hidden border border-surface-lighter/40">
            <TimelapseCanvas strokes={strokes} />
            <FloatingReactions items={reactions} onDone={onReactionDone} />
          </div>
          <ReactionBar onReact={onReact} />
        </div>
      )}

      {/* Player results */}
      <div
        className="w-full max-w-sm flex flex-col gap-2 stagger lg:flex-1 short-land:flex-1"
        style={{ animationDelay: "150ms" }}
      >
        {sorted.map((p, newRank) => {
          const oldRank = prevRankMap[p.id] ?? newRank;
          const pointsGained = p.score - (prevScores[p.id] ?? 0);
          const rankChange = oldRank - newRank; // positive = moved up

          return (
            <div
              key={p.id}
              className={`animate-slide-up flex items-center gap-3 rounded-2xl px-4 py-3 ${
                p.id === myId
                  ? "glass border border-accent/30 bg-accent/10"
                  : "glass"
              }`}
            >
              {/* Medal / rank */}
              <span className="w-7 text-center text-lg shrink-0">
                {newRank === 0 ? "👑" : newRank === 1 ? "🥈" : newRank === 2 ? "🥉" : `${newRank + 1}.`}
              </span>

              {/* Avatar */}
              <span className="text-lg shrink-0">{getAvatar(p.id)}</span>

              {/* Name */}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{p.name}</span>
                {bonuses[p.id]?.map((b) => (
                  <span key={b.kind} className="block truncate text-[10px] font-bold text-warning">
                    {bonusLabel(b)}
                  </span>
                ))}
              </span>

              {/* Points gained */}
              {pointsGained > 0 && (
                <span className="text-xs font-black text-success shrink-0 bg-success/10 rounded-lg px-2 py-0.5">
                  +{pointsGained}
                </span>
              )}

              {/* Rank movement */}
              {rankChange > 0 && (
                <span className="text-xs font-black text-lime shrink-0">↑{rankChange}</span>
              )}
              {rankChange < 0 && (
                <span className="text-xs font-bold text-danger/50 shrink-0">↓{Math.abs(rankChange)}</span>
              )}

              {/* Total score */}
              <span className="font-mono text-sm font-black text-accent-light w-10 text-right shrink-0">
                {p.score}
              </span>
            </div>
          );
        })}
      </div>

      </div>

      {/* Countdown */}
      <div
        className="animate-slide-up flex items-center gap-3 glass rounded-2xl px-6 py-3"
        style={{ animationDelay: "300ms" }}
      >
        <span className="text-sm text-foreground/40">
          {isLastRound ? "Game ends in" : "Next round in"}
        </span>
        <span
          className={`text-2xl font-black ${
            countdown <= 3 ? "text-danger animate-pulse-urgent" : "text-warning"
          }`}
        >
          {countdown}
        </span>
      </div>
    </main>
  );
}
