import type { TurnBonus } from "./types";

/** Short text for a bonus, e.g. "🔥 3 in a row +20" */
export function bonusLabel(bonus: TurnBonus): string {
  switch (bonus.kind) {
    case "first":
      return `⚡ First +${bonus.points}`;
    case "streak":
      return `🔥 ${bonus.streak} in a row +${bonus.points}`;
    case "clear":
      return `🎨 Clear drawing +${bonus.points}`;
  }
}
