// Server-side validation: never trust what a client sends.
import type { ClientMessage, LatLng, RoomSettings, Stroke } from "../src/lib/types";
import { DEFAULT_SETTINGS } from "../src/lib/types";
import { isGeoRegion } from "../src/lib/regions";
import { WORD_CATEGORIES } from "../src/lib/words";

export const LIMITS = {
  nameLength: 20,
  textLength: 100,
  customWordsLength: 5000,
  strokePoints: 2000,
  strokesPerTurn: 3000,
  canvasWidth: 800,
  canvasHeight: 600,
  messageBytes: 64 * 1024,
} as const;

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

/** Trim, drop control characters and cap length. Returns "" for non-strings. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

export function parseMessage(raw: string): ClientMessage | null {
  if (raw.length > LIMITS.messageBytes) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || typeof data.type !== "string") return null;
    return data as ClientMessage;
  } catch {
    return null;
  }
}

export function sanitizeSettings(raw: unknown, current: RoomSettings): RoomSettings {
  if (!raw || typeof raw !== "object") return current;
  const s = raw as Partial<RoomSettings>;
  const categories = Array.isArray(s.selectedCategories)
    ? s.selectedCategories.filter((c): c is string => typeof c === "string" && c in WORD_CATEGORIES)
    : [];
  return {
    maxPlayers: clamp(s.maxPlayers, 2, 12, current.maxPlayers),
    language: "en",
    drawTime: clamp(s.drawTime, 15, 240, current.drawTime),
    rounds: clamp(s.rounds, 1, 10, current.rounds),
    gameMode: s.gameMode === "geo" || s.gameMode === "draw" ? s.gameMode : current.gameMode,
    wordCount: clamp(s.wordCount, 1, 5, current.wordCount ?? DEFAULT_SETTINGS.wordCount),
    hints: clamp(s.hints, 0, 5, current.hints),
    geoTime: clamp(s.geoTime, 15, 300, current.geoTime),
    geoRegion: isGeoRegion(s.geoRegion) ? s.geoRegion : current.geoRegion,
    geoMode: s.geoMode === "pin" || s.geoMode === "country" || s.geoMode === "streak" ? s.geoMode : current.geoMode,
    useCustomWords: s.useCustomWords === true,
    customWords: typeof s.customWords === "string" ? s.customWords.slice(0, LIMITS.customWordsLength) : "",
    selectedCategories: [...new Set(categories)],
  };
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function sanitizeStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<Stroke>;
  if (typeof s.color !== "string" || !HEX_COLOR.test(s.color)) return null;
  if (!Array.isArray(s.points) || s.points.length === 0 || s.points.length > LIMITS.strokePoints) return null;
  const points: { x: number; y: number }[] = [];
  for (const p of s.points) {
    if (!p || typeof p.x !== "number" || typeof p.y !== "number") return null;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    points.push({
      x: Math.round(Math.min(LIMITS.canvasWidth, Math.max(0, p.x)) * 10) / 10,
      y: Math.round(Math.min(LIMITS.canvasHeight, Math.max(0, p.y)) * 10) / 10,
    });
  }
  return {
    points,
    color: s.color,
    size: clamp(s.size, 1, 60, 6),
    ...(s.fill === true ? { fill: true } : {}),
  };
}

export function sanitizeLatLng(raw: unknown): LatLng | null {
  if (!raw || typeof raw !== "object") return null;
  const { lat, lng } = raw as Partial<LatLng>;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat: Math.min(90, Math.max(-90, lat)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

/** Simple sliding-window rate limiter, keyed per connection. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  allow(key: string): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
  forget(key: string) {
    this.hits.delete(key);
  }
}
