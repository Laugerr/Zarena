"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Stroke } from "@/lib/types";
import { drawStroke, floodFill } from "@/lib/canvas";

type Tool = "pen" | "eraser" | "fill" | "line";

type CanvasProps = {
  isDrawer: boolean;
  strokes: Stroke[];
  onStroke: (stroke: Stroke) => void;
  onClear: () => void;
  onUndo: () => void;
  /** Drawer: send the stroke being drawn, in small chunks (start = new stroke) */
  onLiveStroke?: (stroke: Stroke, start: boolean) => void;
  /** Guessers: the drawer's stroke in progress, drawn on the overlay */
  liveStroke?: Stroke | null;
};

/** How often the drawer sends live stroke updates */
const LIVE_INTERVAL_MS = 50;

const COLORS = [
  "#000000", "#FFFFFF", "#6B7280",
  "#EF4444", "#F97316", "#EAB308",
  "#22C55E", "#3B82F6", "#8B5CF6",
  "#EC4899", "#06B6D4", "#84CC16",
  "#7C3AED", "#F59E0B", "#14B8A6",
  "#92400E", "#1E3A5F", "#FDE68A",
];

const SIZES = [3, 6, 12, 24, 40];

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "pen",    icon: "✏️", label: "Pen" },
  { id: "eraser", icon: "🧹", label: "Eraser" },
  { id: "fill",   icon: "🪣", label: "Fill" },
  { id: "line",   icon: "📏", label: "Line" },
];

export default function Canvas({ isDrawer, strokes, onStroke, onClear, onUndo, onLiveStroke, liveStroke }: CanvasProps) {
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const previewRef    = useRef<HTMLCanvasElement>(null);
  const lastStrokeCount = useRef(0);
  const isDrawing     = useRef(false);
  const currentPoints = useRef<{ x: number; y: number }[]>([]);
  const lineStartRef  = useRef<{ x: number; y: number } | null>(null);
  const lastPosRef    = useRef<{ x: number; y: number } | null>(null);
  const livePending   = useRef<{ x: number; y: number }[]>([]);
  const liveIsStart   = useRef(true);
  const liveLastSent  = useRef(0);

  const [tool,      setTool]      = useState<Tool>("pen");
  const [color,     setColor]     = useState("#000000");
  const [size,      setSize]      = useState(6);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [scale,     setScale]     = useState(1); // canvas CSS px / logical px

  const activeColor = tool === "eraser" ? "#FFFFFF" : color;

  // ── Scale tracking ────────────────────────────────────────────────────────
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    // Fires once on observe and again whenever the canvas is resized by the layout
    const observer = new ResizeObserver(() => {
      setScale(c.getBoundingClientRect().width / c.width);
    });
    observer.observe(c);
    return () => observer.disconnect();
  }, []);

  // ── Redraw ────────────────────────────────────────────────────────────────
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes) drawStroke(ctx, s);
  }, [strokes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (strokes.length > lastStrokeCount.current && lastStrokeCount.current > 0) {
      for (let i = lastStrokeCount.current; i < strokes.length; i++) {
        drawStroke(ctx, strokes[i]);
      }
    } else {
      redraw();
    }
    lastStrokeCount.current = strokes.length;
  }, [strokes, redraw]);

  useEffect(() => {
    if (strokes.length === 0) { lastStrokeCount.current = 0; redraw(); }
  }, [strokes.length, redraw]);

  // ── Live stroke from the drawer (guessers only) ───────────────────────────
  useEffect(() => {
    if (isDrawer) return;
    const c = previewRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (liveStroke) drawStroke(ctx, liveStroke);
  }, [liveStroke, isDrawer]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    if (!isDrawer) return;
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); onUndo(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDrawer, onUndo]);

  // ── Coords ────────────────────────────────────────────────────────────────
  function getCanvasPos(e: React.MouseEvent | React.TouchEvent) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const src =
      "touches" in e
        ? (e.touches[0] ?? (e as React.TouchEvent).changedTouches[0])
        : e;
    if (!src) return lastPosRef.current ?? { x: 0, y: 0 };
    return {
      x: ((src as Touch | MouseEvent).clientX - rect.left) * scaleX,
      y: ((src as Touch | MouseEvent).clientY - rect.top) * scaleY,
    };
  }

  function getCssPos(e: React.MouseEvent | React.TouchEvent) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const src =
      "touches" in e
        ? (e.touches[0] ?? (e as React.TouchEvent).changedTouches[0])
        : e;
    if (!src) return null;
    const x = (src as Touch | MouseEvent).clientX - rect.left;
    const y = (src as Touch | MouseEvent).clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
    return { x, y };
  }

  // ── Line preview canvas ───────────────────────────────────────────────────
  function clearPreview() {
    const c = previewRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, c.width, c.height);
  }

  function drawLinePreview(start: { x: number; y: number }, end: { x: number; y: number }) {
    const c = previewRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  // ── Live streaming (drawer) ───────────────────────────────────────────────
  /** Send the points gathered since the last update, at most every LIVE_INTERVAL_MS */
  function flushLive() {
    if (!onLiveStroke || livePending.current.length === 0) return;
    const now = Date.now();
    if (now - liveLastSent.current < LIVE_INTERVAL_MS) return;
    liveLastSent.current = now;
    onLiveStroke({ points: livePending.current, color: activeColor, size }, liveIsStart.current);
    livePending.current = [];
    liveIsStart.current = false;
  }

  // ── Event handlers ────────────────────────────────────────────────────────
  function handleStart(e: React.MouseEvent | React.TouchEvent) {
    if (!isDrawer) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    lastPosRef.current = pos;

    if (tool === "fill") {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      floodFill(ctx, pos.x, pos.y, activeColor);
      onStroke({ points: [pos], color: activeColor, size, fill: true });
      return;
    }

    if (tool === "line") {
      lineStartRef.current = pos;
      isDrawing.current = true;
      return;
    }

    // pen / eraser
    isDrawing.current = true;
    currentPoints.current = [pos];
    livePending.current = [pos];
    liveIsStart.current = true;
    liveLastSent.current = 0;
    flushLive();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = activeColor;
    ctx.fill();
  }

  function handleMove(e: React.MouseEvent | React.TouchEvent) {
    if (!isDrawer) return;
    e.preventDefault();

    const cssPos = getCssPos(e);
    setCursorPos(cssPos);

    if (!isDrawing.current) return;
    const pos = getCanvasPos(e);
    lastPosRef.current = pos;

    if (tool === "line") {
      if (lineStartRef.current) {
        drawLinePreview(lineStartRef.current, pos);
        // A line is re-sent whole each time, so every update starts a new live stroke
        livePending.current = [lineStartRef.current, pos];
        liveIsStart.current = true;
        flushLive();
      }
      return;
    }

    currentPoints.current.push(pos);
    livePending.current.push(pos);
    flushLive();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pts = currentPoints.current;
    if (pts.length < 2) return;

    ctx.strokeStyle = activeColor;
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (pts.length === 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
    } else {
      const p0 = pts[pts.length - 3];
      const p1 = pts[pts.length - 2];
      const p2 = pts[pts.length - 1];
      const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      ctx.beginPath();
      ctx.moveTo(mid1.x, mid1.y);
      ctx.quadraticCurveTo(p1.x, p1.y, mid2.x, mid2.y);
      ctx.stroke();
    }
  }

  function handleEnd() {
    if (!isDrawer || !isDrawing.current) return;
    isDrawing.current = false;

    if (tool === "line") {
      const start = lineStartRef.current;
      const end = lastPosRef.current;
      lineStartRef.current = null;
      clearPreview();
      if (start && end && (Math.abs(start.x - end.x) > 1 || Math.abs(start.y - end.y) > 1)) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        onStroke({ points: [start, end], color: activeColor, size });
      }
      return;
    }

    if (currentPoints.current.length > 0) {
      onStroke({ points: [...currentPoints.current], color: activeColor, size });
      currentPoints.current = [];
    }
  }

  // ── Cursor size in CSS px ─────────────────────────────────────────────────
  const cssCursorSize = Math.max(size * scale, 4);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-2 short-land:flex-row short-land:items-stretch short-land:gap-1.5">

      {/* Stage: the board keeps 4:3 and is as large as the free space allows, in both directions */}
      <div className="flex min-h-0 w-full min-w-0 flex-1 items-center justify-center [container-type:size]">
        <div
          className="relative h-[min(100cqh,calc(100cqw*3/4))] w-[min(100cqw,calc(100cqh*4/3))]"
          onMouseLeave={() => { setCursorPos(null); handleEnd(); }}
        >
          <canvas
            ref={canvasRef}
            width={800}
            height={600}
            className="block h-full w-full rounded-2xl border-2 border-surface-lighter bg-white touch-none"
            style={{ cursor: isDrawer ? "none" : "default" }}
            onMouseDown={handleStart}
            onMouseMove={handleMove}
            onMouseUp={handleEnd}
            onTouchStart={handleStart}
            onTouchMove={handleMove}
            onTouchEnd={handleEnd}
          />

          {/* Line preview / live stroke overlay */}
          <canvas
            ref={previewRef}
            width={800}
            height={600}
            className="pointer-events-none absolute inset-0 h-full w-full rounded-2xl"
          />

          {/* Cursor preview */}
          {isDrawer && cursorPos && tool !== "fill" && (
            <div
              className="pointer-events-none absolute rounded-full border-2 transition-none"
              style={{
                left: cursorPos.x,
                top: cursorPos.y,
                width: cssCursorSize,
                height: cssCursorSize,
                transform: "translate(-50%, -50%)",
                backgroundColor:
                  tool === "eraser" ? "rgba(200,200,200,0.3)" : `${activeColor}28`,
                borderColor: tool === "eraser" ? "#9ca3af" : activeColor,
              }}
            />
          )}
          {isDrawer && cursorPos && tool === "fill" && (
            <div
              className="pointer-events-none absolute text-xl select-none"
              style={{ left: cursorPos.x + 6, top: cursorPos.y - 20 }}
            >
              🪣
            </div>
          )}
        </div>
      </div>

      {/* Toolbar: wraps onto more lines on narrow screens instead of hiding tools off-screen;
          on phones held sideways it becomes a column beside the canvas */}
      {isDrawer && (
        <div className="glass w-full max-w-[800px] shrink-0 rounded-2xl px-2 py-2 sm:px-3 short-land:w-auto short-land:overflow-y-auto short-land:px-1.5 short-land:py-1.5">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 short-land:flex-col short-land:flex-nowrap short-land:gap-y-1.5">
            {/* Colors */}
            <div className="flex flex-wrap justify-center gap-1 sm:gap-1.5 short-land:grid short-land:grid-cols-6 short-land:gap-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => { setColor(c); if (tool === "eraser") setTool("pen"); }}
                  title={c}
                  aria-label={`Color ${c}`}
                  className={`h-6 w-6 shrink-0 rounded-full border-2 transition-all sm:h-7 sm:w-7 ${
                    color === c && tool !== "eraser"
                      ? "scale-110 border-foreground shadow-md ring-2 ring-foreground/20"
                      : "border-surface-lighter hover:scale-110 hover:border-foreground/40"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            {/* Sizes, tools, undo, clear */}
            <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 short-land:grid short-land:grid-cols-5 short-land:gap-1">
              {SIZES.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  aria-label={`Brush size ${s}`}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all sm:h-9 sm:w-9 ${
                    size === s ? "border border-accent bg-accent/25" : "hover:bg-surface-lighter"
                  }`}
                >
                  <div
                    className="rounded-full"
                    style={{
                      backgroundColor: tool === "eraser" ? "#6B7280" : color,
                      width: Math.min(s * 0.6, 20),
                      height: Math.min(s * 0.6, 20),
                    }}
                  />
                </button>
              ))}

              <div className="mx-0.5 h-5 w-px shrink-0 bg-surface-lighter/50 short-land:hidden" />

              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  aria-label={t.label}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm transition-all sm:h-9 sm:w-9 ${
                    tool === t.id
                      ? "border border-accent bg-accent/25 text-accent-light"
                      : "bg-surface-lighter/50 text-foreground/50 hover:bg-surface-lighter hover:text-foreground"
                  }`}
                >
                  {t.icon}
                </button>
              ))}

              <div className="mx-0.5 h-5 w-px shrink-0 bg-surface-lighter/50 short-land:hidden" />

              <button
                onClick={onUndo}
                title="Undo (Ctrl+Z)"
                className="h-8 shrink-0 whitespace-nowrap rounded-xl bg-surface-lighter/50 px-2.5 text-xs font-bold short-land:col-span-3 text-foreground/50 transition-all hover:bg-surface-lighter hover:text-foreground sm:h-9"
              >
                ↩ Undo
              </button>
              <button
                onClick={onClear}
                className="h-8 shrink-0 whitespace-nowrap rounded-xl bg-danger/10 px-2.5 text-xs font-bold short-land:col-span-2 text-danger transition-all hover:bg-danger/20 active:scale-90 sm:h-9"
              >
                🗑️ Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
