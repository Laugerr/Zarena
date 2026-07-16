// Guess matching for Draw & Guess: forgiving about case, accents, spaces and punctuation.

/** "Spider-Man", "spider man" and "SPIDERMAN" all become "spiderman"; "Café" becomes "cafe" */
export function normalizeGuess(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // strip accents
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, ""); // drop spaces and punctuation
}

export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export type GuessVerdict = "correct" | "close" | "wrong";

export function judgeGuess(rawGuess: string, rawAnswer: string): GuessVerdict {
  const guess = normalizeGuess(rawGuess);
  const answer = normalizeGuess(rawAnswer);
  if (!guess || !answer) return "wrong";
  if (guess === answer) return "correct";
  // A message that contains the answer ("is it a cat?") would give it away
  if (guess.includes(answer)) return "close";
  // "So close!" — within edit distance 2 of a long-enough answer
  if (answer.length >= 4 && levenshtein(guess, answer) <= 2) return "close";
  return "wrong";
}
