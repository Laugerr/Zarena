import type { PlayerTitle } from "./types";

/** Text for an end-of-game title, e.g. "🤏 So close ×5" */
export function titleLabel({ kind, value }: PlayerTitle): string {
  switch (kind) {
    case "fastest":
      return `⚡ Fastest guesser · ${value}s`;
    case "picasso":
      return `🎨 Picasso · guessed ×${value}`;
    case "streak":
      return `🔥 On fire · ${value} in a row`;
    case "close":
      return `🤏 So close ×${value}`;
  }
}
