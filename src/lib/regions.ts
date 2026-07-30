export type GeoRegion = "world" | "europe" | "asia" | "africa" | "americas" | "oceania";

type Region = {
  label: string;
  emoji: string;
  /** Continents (as named in geo-cities.ts) the pack draws from; null = all of them */
  continents: string[] | null;
  /** How fast points drop with distance: smaller regions are stricter, so guesses still spread out */
  scoreKm: number;
  /** Where the guess map opens, [south-west, north-east]; null = the whole world */
  bounds: [[number, number], [number, number]] | null;
};

export const REGIONS: Record<GeoRegion, Region> = {
  world: { label: "World", emoji: "🌍", continents: null, scoreKm: 3000, bounds: null },
  europe: { label: "Europe", emoji: "🏰", continents: ["Europe"], scoreKm: 1000, bounds: [[35, -24], [66, 40]] },
  asia: { label: "Asia", emoji: "🏯", continents: ["Asia"], scoreKm: 2000, bounds: [[-10, 28], [50, 146]] },
  africa: { label: "Africa", emoji: "🦁", continents: ["Africa"], scoreKm: 1800, bounds: [[-35, -18], [37, 51]] },
  americas: { label: "Americas", emoji: "🗽", continents: ["North America", "South America"], scoreKm: 2500, bounds: [[-46, -124], [52, -34]] },
  oceania: { label: "Oceania", emoji: "🦘", continents: ["Oceania"], scoreKm: 1200, bounds: [[-47, 112], [-10, 179]] },
};

export function isGeoRegion(value: unknown): value is GeoRegion {
  return typeof value === "string" && Object.hasOwn(REGIONS, value);
}

/** 5,000 points for a perfect guess, dropping with the distance */
export function geoPoints(distanceKm: number, region: GeoRegion): number {
  return Math.round(5000 * Math.exp(-distanceKm / REGIONS[region].scoreKm));
}
