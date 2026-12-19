import type { EstateParkingReceipt, Instance, ProjectedMesh } from "../contracts";

/** A unique residential building whose entrances belong to one local court. */
export type EstateParkingHome = Readonly<{
  id: string;
  providerId: string;
  entrances: number;
  floors: number;
  /** Explicit occupancy programme, never guessed from storefront appearance. */
  residentialFloors?: number;
  /** Director override for the generic housing estimate (units per landing). */
  flatsPerLanding?: number;
  /** Geometry/signed provider survey, or fallback to declared section count. */
  entranceSource?: "native" | "metadata";
}>;

/** Policy for a surveyed residential yard, with measured capacity kept separate. */
export type EstateParkingSite = Readonly<{
  kind: "compact" | "spacious";
  hasVehicleAccess: boolean;
  /** Number physically supportable with a joined lane and clear swept turns. */
  capacity: number;
  /** Number actually placed and accepted, never merely requested. */
  placed: number;
  centrality?: number;
  transitAccess?: number;
  cost?: number;
  /** Direct preference in spaces per dwelling. Explicit zero opts out. */
  spacesPerFlat?: number;
}>;

/** Diagnostics are transported separately from every native builder's controls. */
export type EstateParkingDemand = EstateParkingReceipt;

type Family = Readonly<{ landing: number; entrance: RegExp; paired?: true }>;
// The assets expose entrances and floor bands, not apartment interiors. These
// are intentionally editable gameplay assumptions, not a census or building code.
const families = new Map<string, Family>([
  ["russia.khrushchyovka", { landing: 3, entrance: /^front\.s\d+\.f1\.core\.entrance\.door$/ }],
  ["russia.brezhnevka", { landing: 4, entrance: /^section\d+\.front\.entry\.leaf$/ }],
  [
    "russia.stalinka",
    { landing: 3, entrance: /^street\.front\.b\d+\.f1\.portal\.(left|right)$/, paired: true },
  ],
]);

type HomeStock = Pick<Instance, "id" | "classId" | "providerId" | "params"> &
  Readonly<{ meshes: readonly Pick<ProjectedMesh, "surfaces">[] }>;
type Programme = Pick<EstateParkingHome, "residentialFloors" | "flatsPerLanding">;

/** @param value - Untrusted builder count. @param limit - Maximum supported for this field.
 * @returns A real nonnegative integer, not a coerced float or string, or undefined. */
function count(value: unknown, limit: number): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= limit
    ? value
    : undefined;
}

/** @param value - Normalized world/editor input. @param fallback - Default for missing or non-finite data.
 * @returns A bounded continuous preference that preserves explicit zero. */
function normalized(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

/** @param item - Complete projected housing stock; never a cropped door-only fragment.
 * @param programme - Optional genuinely authored occupancy of this address.
 * @returns A reusable summary of separately served entrances, or no estimate for unsupported stock.
 * The native names exclude roof hatches, shop doors, and double-counted portal leaves. If
 * surfaces were omitted at the chosen tier, a real provider section count is a weaker fallback. */
export function estateParkingHome(
  item: HomeStock,
  programme: Programme = {},
): EstateParkingHome | undefined {
  const family = families.get(item.providerId);
  const floors = count(item.params?.floors, 60);
  if (!family || item.classId !== "apartment" || !floors || !item.id) return;
  const entrances = new Set<string>();
  for (const mesh of item.meshes)
    for (const surface of mesh.surfaces ?? []) {
      if (surface.partType !== "russia:EntranceDoor" || !family.entrance.test(surface.part))
        continue;
      entrances.add(family.paired ? surface.part.replace(/\.(left|right)$/, "") : surface.part);
    }
  const sections = count(item.params?.sections, 32);
  // If a non-full projection disagrees with the section plan, do not mark
  // the resulting planning count as physical proof from the indexed leaf set.
  const native =
    entrances.size > 0 && entrances.size <= 32 && (!sections || entrances.size === sections);
  const known = native ? entrances.size : sections;
  if (!known) return;
  return {
    id: item.id,
    providerId: item.providerId,
    entrances: known,
    floors,
    ...programme,
    entranceSource: native ? "native" : "metadata",
  };
}

type Dwelling = Readonly<{ count: number; native: boolean }>;
/** @param home - Address in the actual served building group.
 * @returns A dwelling estimate and evidence rank, not an occupied count. */
function dwelling(home: EstateParkingHome): Dwelling | undefined {
  const entrances = count(home.entrances, 32);
  const storeys = count(home.floors, 60);
  const occupied =
    home.residentialFloors === undefined ? storeys : count(home.residentialFloors, storeys ?? 0);
  const landing =
    home.flatsPerLanding === undefined
      ? families.get(home.providerId)?.landing
      : count(home.flatsPerLanding, 12);
  if (!home.id || !entrances || !storeys || occupied === undefined || !landing) return;
  return { count: entrances * occupied * landing, native: home.entranceSource === "native" };
}

/** @param homes - Only distinct, physically served residential addresses, not every nearby building.
 * @param site - Local preferences and independent native capacity/placement measurements.
 * @returns Estimated dwellings, a design target and the actual deliverable supply.
 * A spacious estate asks for at least ten, but never invents or emits asphalt or parking.
 * Changes to demand cannot enlarge a lot or retroactively admit a missing road. */
export function estateParkingDemand(
  homes: readonly EstateParkingHome[],
  site: EstateParkingSite,
): EstateParkingDemand {
  const groups = new Map<string, { rank: number; values: Set<number> }>();
  for (const [index, home] of homes.entries()) {
    const summary = dwelling(home);
    // Missing IDs must not conflate multiple unknown buildings. Native
    // evidence wins over duplicates from a lower confidence renderer tier.
    const id = home.id ? "id:" + home.id : "unknown:" + String(index);
    const rank = summary ? (summary.native ? 2 : 1) : 0;
    const existing = groups.get(id);
    if (!existing || rank > existing.rank)
      groups.set(id, { rank, values: new Set(summary ? [summary.count] : []) });
    else if (rank === existing.rank && summary) existing.values.add(summary.count);
  }
  let estimatedDwellings = 0,
    unknownBuildings = 0,
    native = 0,
    fallback = 0;
  for (const { rank, values } of groups.values()) {
    // Conflicting records at the same evidence level are not arrival-order dependent.
    if (values.size !== 1) {
      unknownBuildings++;
      continue;
    }
    estimatedDwellings += Number(values.values().next().value);
    if (rank === 2) native++;
    else fallback++;
  }
  // This is a soft simulation preference: centrality/transit lower demand,
  // relative prosperity raises it, and density already enters through housing stock.
  const defaultRate =
    0.44 +
    0.18 * (normalized(site.cost, 0.5) - 0.5) -
    0.12 * (normalized(site.centrality, 0.5) - 0.5) -
    0.1 * (normalized(site.transitAccess, 0.5) - 0.5);
  const rate = normalized(site.spacesPerFlat, defaultRate);
  const proportional = Math.round(estimatedDwellings * rate);
  const targetSpaces =
    site.kind === "spacious" && rate > 0 && estimatedDwellings > 0
      ? Math.max(10, proportional)
      : proportional;
  const capacity = site.hasVehicleAccess ? (count(site.capacity, Number.MAX_SAFE_INTEGER) ?? 0) : 0;
  const placed = Math.min(capacity, count(site.placed, Number.MAX_SAFE_INTEGER) ?? 0);
  const confidence = native
    ? fallback || unknownBuildings
      ? "mixed"
      : "native"
    : fallback
      ? unknownBuildings
        ? "mixed"
        : "metadata"
      : "unknown";
  return {
    estimatedDwellings,
    targetSpaces,
    capacity,
    placed,
    unmet: Math.max(0, targetSpaces - placed),
    confidence,
    unknownBuildings,
  };
}
