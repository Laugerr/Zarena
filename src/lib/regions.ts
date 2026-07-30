export type GeoRegion = "world" | "europe" | "asia" | "africa" | "americas" | "oceania";

type Region = {
  label: string;
  emoji: string;
  /** Continents (as named in geo-cities.ts) the pack draws from; null = all of them */
  continents: string[] | null;
};

export const REGIONS: Record<GeoRegion, Region> = {
  world: { label: "World", emoji: "🌍", continents: null },
  europe: { label: "Europe", emoji: "🏰", continents: ["Europe"] },
  asia: { label: "Asia", emoji: "🏯", continents: ["Asia"] },
  africa: { label: "Africa", emoji: "🦁", continents: ["Africa"] },
  americas: { label: "Americas", emoji: "🗽", continents: ["North America", "South America"] },
  oceania: { label: "Oceania", emoji: "🦘", continents: ["Oceania"] },
};

export function isGeoRegion(value: unknown): value is GeoRegion {
  return typeof value === "string" && Object.hasOwn(REGIONS, value);
}
