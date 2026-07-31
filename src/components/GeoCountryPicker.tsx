"use client";

import { useState } from "react";

type GeoCountryPickerProps = {
  choices: string[];
  onPick: (country: string) => void;
  hasGuessed: boolean;
};

/** Answer buttons for the guess-the-country modes, in place of the map */
export default function GeoCountryPicker({ choices, onPick, hasGuessed }: GeoCountryPickerProps) {
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <div className="glass flex h-full flex-col justify-center gap-2 overflow-y-auto rounded-2xl p-3">
      <p className="text-center text-xs font-bold uppercase tracking-wider text-foreground/40">
        {hasGuessed ? "✓ Answer locked in!" : "Which country is this?"}
      </p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1 short-land:grid-cols-1">
        {choices.map((country) => (
          <button
            key={country}
            onClick={() => {
              setPicked(country);
              onPick(country);
            }}
            disabled={hasGuessed}
            aria-pressed={picked === country}
            className={`min-h-12 rounded-xl border px-2 py-2 text-sm font-black transition-all active:scale-95 short-land:min-h-10 ${
              picked === country
                ? "border-accent bg-accent text-white"
                : "border-surface-lighter bg-surface-light hover:border-accent hover:bg-accent/20 disabled:opacity-40 disabled:hover:border-surface-lighter disabled:hover:bg-surface-light"
            }`}
          >
            {country}
          </button>
        ))}
      </div>
    </div>
  );
}
