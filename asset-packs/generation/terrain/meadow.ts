import type { Context, XZ } from "../contracts";
import { fade, noise, type Knot } from "./fields";

type Site = XZ &
  Pick<
    Knot,
    "road" | "sea" | "wet" | "urban" | "settlement" | "major" | "field" | "urbanity"
  >;

/** @param seed - Town seed, shared between detached and garden stock.
 * @param p - Absolute metres, independent of clipping and LOD.
 * @returns Growth outside a meandering strip kept clear of new thickets. */
export function mownMargin(seed: number, p: XZ) {
  const bend = Math.abs(noise(seed ^ 167, p.x, p.z, 31) + 0.22 * noise(seed ^ 239, p.x, p.z, 13));
  return 1 - fade(bend - 0.085, 0.115);
}

/** @param seed - Immutable map seed.
 * @param p - Signed terrain distances at one absolute address.
 * @param context - Effective district, never the whole-map style alone.
 * @param layer - Understorey and pigment share the full belt; only the
 * sheltered cores need another mature crown in a detached district.
 * @returns Shared mature grove, shrub and soil potential in the gaps of
 * modern residential districts. This is not permission to occupy space:
 * only the final street/lot clearance can grant a root. */
export function groveCover(
  seed: number,
  p: Site,
  context?: Context,
  layer: "ground" | "canopy" = "ground",
): number {
  // The intervening garden neighbourhoods already have a separate meadow
  // and planted-vacancy pass. A sparse district, however, may lie well
  // INSIDE the continuous city grade, where wilderness fades to zero.
  const density = context?.density ?? 0.63;
  const sparse = density > 0 && density < 0.32;
  if (
    context?.region !== "russia" ||
    (context.era !== undefined && context.era !== "modern") ||
    (!sparse && density < 0.54) ||
    (context.industry ?? 0) >= 0.45 ||
    context.urbanDetail === 0 ||
    p.urban >= -13 ||
    p.settlement <= 7 ||
    p.road <= 7 ||
    p.major <= 13 ||
    p.sea <= 37 ||
    p.wet <= 14 ||
    p.field <= 6
  )
    return 0;
  // Past the public shoulder, long irregular bands alternate with open
  // ground. A second, smaller climate scale frays the edge of the grove.
  // Do not let a change of season, LOD or page move the stems.
  const belt =
    noise(seed ^ 3787, p.x + 0.31 * p.z, p.z, 39) +
    0.32 * noise(seed ^ 1087, p.x, p.z, 15);
  const clear = (1 - fade(p.road - 7, 4)) * (1 - fade(-p.urban - 13, 10));
  const civic =
    (context.centrality ?? 0.28) * (0.54 + 0.3 * (context.cost ?? 0.4));
  const potential = clear * (context.urbanDetail ?? 1) * (1 - civic);
  if (!sparse) return potential * (0.28 + 0.72 * fade(0.2 - belt, 1.09));

  // A thinning swathe, not a newly planted forest in every vacant yard.
  // The same broad belt continues across district and page boundaries.
  // Keep a shorter fringe either side of the core and let a sinuous
  // clearing run through it. The rural stratum resumes on the outside.
  const outskirts = (1 - fade(p.urbanity - 0.45, 0.45)) *
    (1 - fade(density, 0.24)) * fade((context.centrality ?? 0.28) - 0.42, 0.24);
  if (!outskirts || context.plantCover === 0) return 0;
  // Taper the new stock to zero before the established garden threshold.
  // Keep the same cut line there: the existing meadow takes over at 0.32.
  const stand = mownMargin(seed, p) * fade(0.48 - belt, 0.93);
  const ground = potential * outskirts * (context.plantCover ?? 1) * fade(density - 0.28, 0.04);
  return ground * (layer === "canopy" ? 0.38 * stand * stand : 0.85 * stand);
}

/** @param seed - Planting district seed. @param p - Distances to the
 * nearest physical kerb and principal route in world metres. @param context -
 * Authored development. @returns A planted mineral-to-grass transition
 * behind a main road, never a uniformly green strip along every kerb. */
export function island(seed: number, p: Site, context?: Context): number {
  if (
    p.major >= 35 ||
    p.road <= 6.5 ||
    p.urban >= -13 ||
    p.sea <= 35 ||
    p.wet <= 4 ||
    p.field <= 0 ||
    context?.era === "medieval" ||
    (context?.density ?? 0.6) < 0.52 ||
    context?.urbanDetail === 0
  )
    return 0;
  // A continuous public hard shoulder runs inside the first 6.5 m.
  // Open cross-routes break the longer beds into non-uniform sections;
  // do not lay a green strip across the whole town or around every road.
  const clear = (1 - fade(p.road - 6.5, 4.5)) * fade(p.major - 21, 14);
  const path = Math.abs(noise(seed ^ 8153, p.x, p.z, 36) - 0.15);
  const openings = 1 - fade(path - 0.065, 0.12);
  const rhythm =
    noise(seed ^ 6817, p.x, p.z, 27) + 0.27 * noise(seed ^ 1281, p.x, p.z, 9);
  return (
    clear *
    openings *
    (0.23 + 0.75 * fade(0.49 - rhythm, 0.94)) *
    (1 - fade(-p.urban - 13, 12)) *
    (context?.urbanDetail ?? 1)
  );
}

/** @param seed - Terrain seed. @param p - Same survey used for the land shade.
 * @param context - Local urban detail and global climate, if authored.
 * @param channel - Painted ground follows both natural tufts and tended
 * islands. A stock volunteer must not be requested again just because
 * the ground beneath an already furnished shrub bed became greener.
 * @returns A continuous, signed, non-uniform habitat rather than new
 * reservations. Street and parcel claims always outrank volunteer planting. */
export function verges(
  seed: number,
  p: Site,
  context?: Context,
  channel: "soil" | "volunteer" = "soil",
): number {
  if (
    p.road < 2.5 ||
    p.wet < 2 ||
    p.sea < 22.7 ||
    context?.era === "medieval" ||
    context?.density === 0
  )
    return 0;
  const shore = fade(p.sea - 35, 13);
  const town = fade(Math.min(p.urban, p.settlement), 5);
  if (!town) return 0;
  const seedbed =
    noise(seed ^ 3153, p.x, p.z, 19) + 0.46 * noise(seed ^ 187, p.x, p.z, 7);
  // A city outline is not a single poured plaza. In moderately occupied
  // garden districts the gaps left between real pads carry turf and clay,
  // not downtown aggregate. This is only pigment: never author a tree or
  // another walkable plane on a service strip, field or signed reservation.
  const density = context?.density ?? 1;
  const gardens =
    channel === "soil" && p.urban < -8 && p.field > 0 && p.sea > 35
      ? (1 - fade(density - 0.24, 0.08)) *
        fade(density - 0.5, 0.06) *
        (1 - fade(-p.urban - 8, 9)) *
        (1 - fade(p.road - 4, 6)) *
        (1 - fade(p.sea - 35, 8)) *
        (0.68 + 0.27 * fade(0.45 - seedbed, 1)) *
        (context?.urbanDetail ?? 1)
      : 0;
  return Math.max(
    gardens,
    channel === "soil" ? groveCover(seed, p, context) : 0,
    channel === "soil" ? island(seed, p, context) : 0,
    town *
      (context?.urbanDetail ?? 1) *
      (1 - fade(p.road - 2.5, 5)) *
      Math.max(0.8 * shore, fade(0.24 - seedbed, 0.49)),
  );
}

/** @param seed - Shared terrain seed. @param p - World, never page, metres.
 * @param snow - Authorial seasonal cover. @returns Fraction of stalks above
 * the snow line. Exposed patches recede monotonically with rising cover. */
export function exposed(seed: number, p: XZ, snow = 0) {
  if (!snow) return 1;
  if (snow >= 1) return 0;
  const drift =
    0.55 * noise(seed ^ 1857, p.x, p.z, 13) +
    0.45 * noise(seed ^ 1589, p.x, p.z, 5);
  return fade(snow - 0.36 - drift * 0.32, 0.42);
}

/** @param seed - Global landscape address seed.
 * @param p - Signed, world-space survey (metres).
 * @param context - Local climate, density and detail.
 * @returns Wet meadow and scrub potential between the last built frontages
 * and the unmodified biome. Roots, distant canopy and road-level soil read
 * this one field. No dependency on camera, page ownership, or draw order. */
export function edgeCover(
  seed: number,
  p: XZ &
    Pick<
      Knot,
      "road" | "sea" | "wet" | "urban" | "urbanity" | "settlement" | "field"
    >,
  context?: Context,
): number {
  const d = Math.min(p.urban, p.settlement);
  if (
    d <= -13 ||
    d >= 90 ||
    p.road <= 2.6 ||
    p.sea <= 31 ||
    p.wet <= 2.5 ||
    p.field <= 0 ||
    context?.density === 0 ||
    context?.urbanDetail === 0
  )
    return 0;
  const verge = (1 - fade(d + 13, 21)) * fade(d - 38, 52);
  const dry =
    (1 - fade(p.wet - 2.5, 6)) *
    (1 - fade(p.sea - 31, 8)) *
    (1 - fade(p.field, 6));
  const opening = (1 - fade(p.road - 2.6, 4.8)) * (1 - 0.78 * p.urbanity);
  // One broad habitat, broken by narrower swales. The gate prevents
  // a circular hedge around every city in otherwise open pasture.
  const moisture =
    noise(seed ^ 899, p.x, p.z, 48) + 0.45 * noise(seed ^ 989, p.x, p.z, 14);
  const habitat = 0.18 + 0.82 * fade(0.56 - moisture, 1.1);
  return (
    verge *
    dry *
    opening *
    habitat *
    (context?.urbanDetail ?? 1) *
    Math.min(1, 0.36 + (context?.density ?? 0.63))
  );
}
