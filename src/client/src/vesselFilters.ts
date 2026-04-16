import type { Vessel } from "./types";

export type MapFilterState = {
  mmsiQuery: string;
  nameQuery: string;
  destinationQuery: string;
  minSog: string;
  /** String so the "max on map" field can be cleared while typing. Parsed on use. */
  maxDisplayedStr: string;
};

const DEFAULT_MAX = 5000;

export const defaultMapFilters: MapFilterState = {
  mmsiQuery: "",
  nameQuery: "",
  destinationQuery: "",
  minSog: "",
  maxDisplayedStr: String(DEFAULT_MAX),
};

export function parseMaxDisplayed(s: string): number {
  const n = parseInt(s.replace(/\s/g, ""), 10);
  if (!Number.isFinite(n) || n < 100) return DEFAULT_MAX;
  return Math.min(100_000, n);
}

function matchesMmsi(v: Vessel, q: string): boolean {
  const raw = q.trim();
  if (!raw) return true;
  return v.mmsi.includes(raw);
}

function matchesName(v: Vessel, q: string): boolean {
  const raw = q.trim().toLowerCase();
  if (!raw) return true;
  const name = v.name?.toLowerCase() ?? "";
  if (!name) return false;
  return raw.split(/\s+/).filter(Boolean).every((w) => name.includes(w));
}

function normalizeDestinationText(d: string): string {
  return d
    .replace(/@/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function matchesDestination(v: Vessel, q: string): boolean {
  const raw = q.trim();
  if (!raw) return true;
  const d = normalizeDestinationText(v.destination ?? "");
  if (!d) return false;
  const words = raw
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return true;
  return words.every((w) => d.includes(w));
}

function matchesMinSog(v: Vessel, minSogStr: string): boolean {
  const s = minSogStr.trim();
  if (!s) return true;
  const min = Number(s);
  if (!Number.isFinite(min)) return true;
  const sog = v.sog;
  if (sog == null || Number.isNaN(sog)) return false;
  return sog >= min;
}

/** Human-readable AIS navigational status (ITU-R M.1371). */
export function describeNavStatus(code: number | undefined): string {
  if (code == null || Number.isNaN(code)) return "—";
  switch (code) {
    case 0: return "Under way (engine)";
    case 1: return "At anchor";
    case 2: return "Not under command";
    case 3: return "Restricted manoeuvrability";
    case 4: return "Constrained by draught";
    case 5: return "Moored";
    case 6: return "Aground";
    case 7: return "Fishing";
    case 8: return "Under way (sailing)";
    case 9: return "Reserved (HSC)";
    case 10: return "Reserved (WIG)";
    case 11: case 12: case 13: return "Reserved";
    case 14: return "AIS-SART / MOB / EPIRB";
    case 15: return "Not defined";
    default: return `Status ${code}`;
  }
}

/** Human-readable AIS ship and cargo type (IMO table, simplified). */
export function describeShipType(code: number | undefined): string {
  if (code == null || Number.isNaN(code)) return "—";
  const t = Math.floor(code);
  if (t === 0) return "Not available";
  if (t >= 20 && t <= 28) return "WIG";
  if (t >= 30 && t <= 39) return "Fishing";
  if (t >= 40 && t <= 49) return "High-speed craft";
  if (t >= 50 && t <= 59) return "Special";
  if (t >= 60 && t <= 69) return "Passenger";
  if (t >= 70 && t <= 79) return "Cargo";
  if (t >= 80 && t <= 89) return "Tanker";
  if (t >= 90 && t <= 99) return "Other";
  return `Type ${t}`;
}

/**
 * Filter and cap vessels from a pre-built list (already sorted by updatedAt
 * from VesselStore.getFiltered).
 */
export function applyFilters(
  vessels: Vessel[],
  filters: MapFilterState
): Vessel[] {
  const hasMmsiFilter = filters.mmsiQuery.trim().length > 0;
  const hasNameFilter = filters.nameQuery.trim().length > 0;
  const hasDestFilter = filters.destinationQuery.trim().length > 0;
  const hasSogFilter = filters.minSog.trim().length > 0;

  if (!hasMmsiFilter && !hasNameFilter && !hasDestFilter && !hasSogFilter)
    return vessels;

  return vessels.filter(
    (v) =>
      matchesMmsi(v, filters.mmsiQuery) &&
      matchesName(v, filters.nameQuery) &&
      matchesDestination(v, filters.destinationQuery) &&
      matchesMinSog(v, filters.minSog)
  );
}
