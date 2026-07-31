import type { GeoLocation } from "./types";
import { CITIES } from "./geo-cities";
import { REGIONS, type GeoRegion } from "./regions";

const pickOne = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

/** Keep the items that pass, or all of them when none do */
const prefer = <T>(items: T[], test: (item: T) => boolean): T[] => {
  const kept = items.filter(test);
  return kept.length > 0 ? kept : items;
};

/** "Paris, France" → "France"; city-states like "Singapore" are their own country */
export function countryOf(name: string): string {
  return name.split(",").pop()!.trim();
}

/**
 * Picks a continent, then a country, then a city, so places with many cities in the list
 * (Europe, the USA) don't come up more often than the others.
 * `previous` = this game's earlier locations: cities never repeat, countries and
 * back-to-back continents are avoided while there is something else left.
 */
export function generateRandomLocation(previous: GeoLocation[] = [], region: GeoRegion = "world"): GeoLocation {
  const { continents } = REGIONS[region];
  const usedCities = new Set(previous.map((p) => p.name));
  const usedCountries = new Set(previous.map((p) => countryOf(p.name)));
  const lastContinent = previous.at(-1)?.continent;

  let pool = CITIES.filter((c) => !continents || continents.includes(c.continent));
  pool = prefer(pool, (c) => !usedCities.has(c.name));
  pool = prefer(pool, (c) => !usedCountries.has(countryOf(c.name)));
  pool = prefer(pool, (c) => c.continent !== lastContinent);
  const continent = pickOne([...new Set(pool.map((c) => c.continent))]);
  pool = pool.filter((c) => c.continent === continent);
  const country = pickOne([...new Set(pool.map((c) => countryOf(c.name)))]);
  const city = pickOne(pool.filter((c) => countryOf(c.name) === country));

  const [pano, lat, lng] = pickOne(city.spots);
  const heading = Math.floor(Math.random() * 360);

  return {
    id: `geo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pano,
    position: { lat, lng },
    heading,
    name: city.name,
    continent: city.continent,
  };
}

/** Countries and territories in the list where people drive on the left */
const DRIVES_LEFT = new Set([
  "UK", "Japan", "Hong Kong", "Singapore", "Malaysia", "Thailand", "Indonesia", "India",
  "South Africa", "Kenya", "Uganda", "Botswana", "Lesotho", "Eswatini",
  "Australia", "New Zealand",
]);

/** Two hints that narrow it down without giving the country away */
export function locationHints(location: GeoLocation, region: GeoRegion = "world"): [string, string] {
  const country = countryOf(location.name);
  const side = DRIVES_LEFT.has(country) ? "left" : "right";
  return [
    `They drive on the ${side} here`,
    // In a one-continent pack everyone already knows the continent
    REGIONS[region].continents?.length === 1
      ? `The country starts with "${country[0]}"`
      : `${location.continent} · starts with "${country[0]}"`,
  ];
}

/** The right country and up to 3 others from the same pack (same continent first), shuffled */
export function countryChoices(location: GeoLocation, region: GeoRegion = "world"): string[] {
  const { continents } = REGIONS[region];
  const answer = countryOf(location.name);
  const choices = [answer];
  while (choices.length < 4) {
    let pool = CITIES.filter((c) => !choices.includes(countryOf(c.name)));
    pool = pool.filter((c) => !continents || continents.includes(c.continent));
    if (pool.length === 0) break;
    pool = prefer(pool, (c) => c.continent === location.continent);
    choices.push(pickOne([...new Set(pool.map((c) => countryOf(c.name)))]));
  }
  return choices
    .map((name) => ({ name, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map((c) => c.name);
}
