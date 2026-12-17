import { LAND_USES, type PageInput, type Surface, type XZ } from "../contracts";
import { dice } from "../core/geometry";
import { address, distance, interpolate } from "./metric";
import type { District } from "./district";

/** A planning preference, never an editor land use or a placement permit. */
export type SoftDistrict = "core" | "panel" | "private" | "work";

/** Blended seeded patches use the native street lattice, not world axes.
 * Both banks of a block read the same neighbours before choosing a use. */
export function inferDistrict(
  input: PageInput,
  surface: Surface,
  d: District,
  i: number,
  j: number,
  ring: readonly [XZ, XZ, XZ, XZ],
  widths: readonly number[],
): SoftDistrict | undefined {
  // Bring inferred neighbourhoods only to intentionally placed cities first.
  // The legacy macro settlements keep their existing signed lot inventory.
  if (
    d.zone.role !== "city" ||
    d.zone.id.startsWith("~auto:") ||
    d.pitch < 60 ||
    widths.filter((w) => w > 0).length < 2
  )
    return;
  const [a, b, c, e] = ring;
  const mid = interpolate(interpolate(a, c, 0.5), interpolate(b, e, 0.5), 0.5);
  const local = input.contextAt(mid);
  const density = local.density ?? d.density;
  if (
    local.region !== "russia" ||
    (local.era ?? "modern") !== "modern" ||
    local.landUse !== undefined ||
    density <= 0 ||
    (local.urbanDetail ?? 1) <= 0 ||
    (local.scifi ?? 0) > 0.65 ||
    input.landUseOverlap?.(ring, LAND_USES) ||
    input.protectedLand?.(ring)
  )
    return;
  const urbanity = surface.urbanityAt?.(mid) ?? 1;
  const centrality =
    local.centrality ?? Math.max(0, 1 - distance(mid, d.center) / d.radius);
  const seed = input.map.seed,
    name = d.zone.id;
  const rand = (key: string) =>
    dice(seed, address(name, "district-grain", key));
  const size = 2.8 + 2.2 * rand("patch span");
  const x = i / size + rand("phase x"),
    z = j / size + rand("phase z");
  const u = Math.floor(x),
    v = Math.floor(z);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const r = smooth(x - u),
    s = smooth(z - v);
  const field = (tag: string) => {
    const knot = (h: number, k: number) =>
      dice(seed, address(name, "district-grain", tag, h, k));
    return (
      (1 - s) * ((1 - r) * knot(u, v) + r * knot(u + 1, v)) +
      s * ((1 - r) * knot(u, v + 1) + r * knot(u + 1, v + 1))
    );
  };
  const largest = Math.max(...widths);
  const activity = local.industry ?? 0.33;
  // A city may have no suitable working quarter. Only a quiet, dry, serviced
  // block can get this preference. The existing compact hall and kerb
  // survey will still decide whether one particular site actually works.
  if (
    activity > 0 &&
    centrality > 0.08 &&
    centrality < 0.58 &&
    urbanity > 0.69 &&
    largest >= 8.8 &&
    largest <= 11 &&
    surface.wetDistance(mid) > 45 &&
    !(surface.urbanReliefAt?.(mid) ?? 0) &&
    rand("work presence") + 0.45 * activity > 0.56 &&
    field("work") > 0.72 - 0.22 * activity
  )
    return "work";
  if (centrality > 0.55 && largest >= 10.6 && field("centre") > 0.4)
    return "core";
  if (
    centrality < 0.49 &&
    largest <= 11 &&
    urbanity > 0.46 &&
    field("gardens") > 0.66 + (density - 0.59) * 0.32
  )
    return "private";
  if (
    density > 0.55 &&
    urbanity > 0.72 &&
    centrality < 0.7 &&
    field("housing") > 0.46
  )
    return "panel";
  return undefined;
}

/** One quiet address can opt out of the dominant stock, independently of
 * finish, personal wealth, or the opposite bank's building choices. */
export function districtCottage(
  lot: {
    readonly districtBias?: SoftDistrict;
    readonly id: string;
    readonly court: boolean;
    readonly exposed: boolean;
    readonly roadWidth: number;
  },
  seed: number,
) {
  return (
    lot.districtBias === "private" &&
    !lot.court &&
    !lot.exposed &&
    lot.roadWidth < 10.6 &&
    dice(seed, lot.id + ":neighbourhood-cottage") < 0.76
  );
}
