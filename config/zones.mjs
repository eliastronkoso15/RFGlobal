/**
 * config/zones.mjs — every route is either "europe" (Europe & nearby) or "far".
 *
 * One rule for every collector, the snapshot store and the API (2026-11-27, owner
 * decision):
 *   - europe → the cheap-fare caps (EUR €100 one-way / €200 round trip, GBP £90 / £180,
 *     or the landing's own priceCeilings) and the Close & Cheap list;
 *   - far    → the long-haul caps (EUR €500 / €1000, GBP £425 / £850 — the same as the
 *     long-haul feed) and the Far for Less list.
 * Whatever the collector (Aegean, SKY express, Wizz, Ryanair, FlyOne, …), a route's zone
 * comes from its destination, never from the provider.
 *
 * The rule is a list of countries:
 *   - EUROPE_COUNTRIES: the EU, the EEA, the UK, Switzerland, the Balkans, Moldova,
 *     Ukraine, plus Turkey and Cyprus. Canary Islands, Madeira and the Azores count as
 *     their country (Europe); French overseas departments have their own country codes
 *     (RE, GP, MQ, …) and are far.
 *   - NEAR_BY_ORIGIN: extra countries that are "nearby" for one origin — from Yerevan the
 *     Caucasus (Georgia, Azerbaijan) and Armenia itself.
 *   - AIRPORT_ZONE: per-airport exceptions, checked first (none yet).
 * Everything else — Middle East, Egypt, North Africa, the Gulf, the Caucasus from Greece,
 * Central Asia, … — is far. An airport we cannot place (no country) counts as europe:
 * the stricter cap is the safe default.
 */
import { airportInfo } from '../airports.mjs';

export const EUROPE_COUNTRIES = new Set([
  // EU
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // EEA, Switzerland, UK and crown dependencies, microstates
  'IS', 'LI', 'NO', 'CH', 'GB', 'GG', 'JE', 'IM', 'GI', 'FO', 'AX', 'AD', 'MC', 'SM', 'VA',
  // Balkans and the east
  'AL', 'BA', 'ME', 'MK', 'RS', 'XK', 'MD', 'UA', 'BY',
  // Nearby by decision
  'TR',
]);

export const NEAR_BY_ORIGIN = {
  EVN: new Set(['AM', 'GE', 'AZ']),
};

/** IATA → 'europe' | 'far', overriding the country rule. */
export const AIRPORT_ZONE = {};

/** Cheap-fare caps (europe) and long-haul caps (far), per currency and trip type. */
export const PRICE_CAPS = {
  europe: {
    EUR: { one_way: 100, weekend: 200, holiday: 200 },
    GBP: { one_way: 90,  weekend: 180, holiday: 180 },
  },
  far: {
    EUR: { one_way: 500, weekend: 1000, holiday: 1000 },
    GBP: { one_way: 425, weekend: 850,  holiday: 850 },
  },
};

/** Country code (any case) of an airport, or null. */
export function countryOf(iata) {
  const cc = airportInfo(String(iata || '').toUpperCase())?.cc;
  return cc ? String(cc).toUpperCase() : null;
}

/** 'europe' | 'far' for a route. `cc` skips the airport lookup when the caller has it. */
export function zoneOf(origin, dest, cc = null) {
  const d = String(dest || '').toUpperCase();
  if (AIRPORT_ZONE[d]) return AIRPORT_ZONE[d];
  const country = (cc ? String(cc).toUpperCase() : null) ?? countryOf(d);
  if (!country) return 'europe';
  if (EUROPE_COUNTRIES.has(country)) return 'europe';
  if (NEAR_BY_ORIGIN[String(origin || '').toUpperCase()]?.has(country)) return 'europe';
  return 'far';
}

export const isFar = (origin, dest, cc = null) => zoneOf(origin, dest, cc) === 'far';

/** Destination IATA of a normalized fare (providers use either spelling). */
export const fareDest = (f) => f?.destinationIata ?? f?.destination ?? null;

/** Origin IATA of a normalized fare. */
export const fareOrigin = (f, fallback = null) => f?.originIata ?? f?.origin ?? fallback;

/**
 * Per-leg pre-filter used inside collectors. A collector's own cap (e.g. "skip a leg
 * over €300") is a europe number; on a far route a leg may cost up to the far one-way cap.
 */
export function legCap(origin, dest, europeCap, currency = 'EUR') {
  if (!isFar(origin, dest)) return europeCap;
  return (PRICE_CAPS.far[currency] ?? PRICE_CAPS.far.EUR).one_way;
}
