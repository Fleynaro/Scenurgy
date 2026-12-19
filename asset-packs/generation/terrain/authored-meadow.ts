import type { Bounds, Context, ContextAt, Reservation, VectorMap, XZ } from "../contracts";
import { signedPolygonDistance, segmentDistance } from "../core/geometry";
import { expand, featureBounds, pointBounds, spatialIndex, touches } from "../core/spatial";
import { fade, noise, type Knot } from "./fields";

const rise = (d: number, width: number) => 1 - fade(d, width);
const hardEdge = 3;
const inwardEdge = 6;
type Claim = Pick<Reservation, "bounds" | "streetSweep">;

export type MeadowCover = Readonly<{
  at: (p: Knot, context: Context | undefined) => number;
}>;

function fromClaim(p: XZ, claim: Claim): number {
  const radial = claim.streetSweep;
  if (radial) return Math.max(0, segmentDistance(p, radial.a, radial.b) - radial.radius);
  const { min, max } = claim.bounds;
  return Math.hypot(Math.max(min.x - p.x, 0, p.x - max.x),
    Math.max(min.z - p.z, 0, p.z - max.z));
}

/** An explicitly planted field can remain green even when development
 * is cleared. The original signed field bounds this presentation right:
 * inherited ambient cover never commissions a spare plot or a building.
 * Efficient when absent; no list of covered pages and no geometry lease. */
export function authoredMeadows(map: VectorMap) {
  if (map.mode !== "exterior" ||
      (map.context?.density !== 0 && !map.features.some(f => f.context?.density === 0))) return;
  const fields = map.features.flatMap(field =>
    field.kind === "area" && field.role === "field" && !field.id.startsWith("~auto:") &&
    (field.floor ?? 0) === 0 && (field.context?.plantCover ?? 0) > 0
      ? [{ bounds: featureBounds(field), value: field }] : []);
  if (!fields.length) return;
  const active = spatialIndex(fields);
  return (bounds: Bounds, reservations: readonly Claim[]): MeadowCover | undefined => {
    if (!active(bounds).length) return;
    // Same hard survey authorities used by street planning and required
    // placement. A native road sweep is narrower than its diagonal AABB;
    // unknown accepted hard parcels are conservatively closed rectangles.
    const hard = spatialIndex(reservations.flatMap((claim) =>
      touches(bounds, expand(claim.bounds, hardEdge))
        ? [{ bounds: expand(claim.bounds, hardEdge), value: claim }] : []));
    return {
      at(p, context) {
        const authored = context?.plantCover ?? 0;
        const town = Math.max(p.urbanity, fade(p.settlement, 12));
        if (!authored || context?.density !== 0 || context.urbanDetail === 0 ||
            (context.cultivation ?? 0) > 0 || context.landUse === "industrial" ||
            context.landUse === "service" || town <= 0.26 || p.field >= 0 ||
            p.forest <= 0 || p.wet <= 6 || p.sea <= 28 || p.road <= 3 || p.major <= 4 ||
            p.riverfront) return 0;
        let edge = 0;
        for (const field of active(pointBounds(p))) {
          const d = signedPolygonDistance(p, field.points);
          edge = Math.max(edge, rise(-d, inwardEdge));
        }
        if (!edge) return 0;
        let access = 1;
        for (const claim of hard(pointBounds(p))) {
          access = Math.min(access, rise(fromClaim(p, claim), hardEdge));
          if (!access) return 0;
        }
        return authored * edge * access * rise(town - 0.26, 0.45) *
          rise(p.forest, 4) * rise(p.wet - 6, 8) * rise(p.sea - 28, 8) *
          rise(p.road - 3, 5) * rise(p.major - 4, 6);
      },
    };
  };
}

export type AuthoredMeadows = ReturnType<typeof authoredMeadows>;

/** Linear albedo on existing soil. Natural climate and drainage give a
 * dry-tuft/green mosaic; no grass roots, surfaces, seasonal snow or
 * grade are created here, and the mineral and seasonal pass stays last. */
export function meadowSward(seed: number, p: Knot, slope: number,
  context: Context | undefined, coverage: number) {
  if (!coverage) return;
  const eroded = rise(slope - 0.13, 0.37);
  const patch = 0.66 * noise(seed ^ 0x2734e, p.x, p.z, 31) +
    0.34 * noise(seed ^ 0xa343d, p.x - 0.37 * p.z, p.z, 11);
  const damp = rise(0.52 * (context?.wetness ?? 0.46) +
    0.18 * fade(p.fresh - 20, 46) + 0.3 * patch -
    0.22 * (context?.warmth ?? 0.5) - 0.23 * eroded + 0.16, 0.69);
  const sleep = context?.winter ? 0.68 : 0;
  const stock = [0.127, 0.224, 0.087], straw = [0.207, 0.197, 0.113];
  const life = damp * (1 - sleep);
  const rgb = straw.map((bare, i) => (bare + (Number(stock[i]) - bare) * life) * (1 + 0.10 * patch));
  return { rgb, mix: coverage * (0.86 + 0.09 * damp) * (1 - eroded) };
}

/** A flat Horizon fan otherwise samples only the centre and the edges.
 * Spend the existing display grid only if a real unblocked interior
 * station would receive cover. Native terrain and shared zipper are intact. */
export function meadowInterior(
  bounds: Bounds, at: (x: number, z: number) => Knot,
  contextAt: ContextAt | undefined, cover: MeadowCover | undefined,
) {
  if (!cover || !contextAt) return false;
  for (let z = bounds.min.z + 8; z < bounds.max.z; z += 8)
    for (let x = bounds.min.x + 8; x < bounds.max.x; x += 8) {
      const p = at(x, z);
      if (p.field < 0 && cover.at(p, contextAt(p)) >= 0.03) return true;
    }
  return false;
}
