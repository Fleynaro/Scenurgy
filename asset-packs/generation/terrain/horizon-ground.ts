import type { Bounds, Context, ContextAt, XZ } from "../contracts";
import { PAGE_SIZE } from "../core/geometry";
import { PITCH, type Knot, type LandSurface } from "./fields";

// Four native intervals retain the macro grass and clay variation without
// the 2,048 faces of an active city page. An entire owner adds at most 48
// vertices and 96 triangles to its 128-face flat sector representation.
/** @returns Interior infill spacing in metres. Delay reading the native lattice
 * until the terrain module graph has finished initializing. */
const districtInfill = () => 4 * PITCH;
type Colour = Readonly<{r: number; g: number; b: number}>;

/** @param context - Fully resolved local director axes.
 * @returns True only on opt-in-compatible, ordinary growing-season land. */
function modernRussianGround(context: Context) {
  return context.region === "russia" && (!context.era || context.era === "modern") &&
    !context.winter && !context.snow && context.density !== 0 && context.urbanDetail !== 0 &&
    context.plantCover !== 0 && context.landUse !== "industrial" && context.landUse !== "service";
}

/** @param bounds - Exactly one signed 128 m owner, already proved planar.
 * @param surface - Native, prepared terrain. Never approximate its water or heights.
 * @param lookup - Author-approved context at the native lattice coordinates.
 * @param colour - Same linear albedo sampled by the original distant fan.
 * @returns Whether the old centre fan erases appreciable live ground pigment.
 * Keep author-guarded forests, fields, waters, mixed countries and opt-outs on
 * their original rendering path. Shifting that choice cannot affect a border. */
export function refineFlatHorizon(
  bounds: Bounds,
  surface: LandSurface,
  lookup: ContextAt | undefined,
  colour: (knot: Knot) => Colour,
) {
  const {min, max} = bounds;
  if (!lookup || max.x - min.x !== PAGE_SIZE || max.z - min.z !== PAGE_SIZE) return false;
  const infill = districtInfill();
  const half = PAGE_SIZE / 2;
  const centreKnot = surface.knot(min.x + half, min.z + half);
  if (Math.min(centreKnot.urban, centreKnot.settlement) >= -10 ||
      !modernRussianGround(lookup(centreKnot))) return false;
  // Only inspect the entire stock when the owner's centre is eligible.
  // Preserve even a narrow foreign/authorial overlay as long as it affects
  // a native sample at all; do not infer regional permission from one point.
  for (let z = min.z; z <= max.z; z += PITCH)
    for (let x = min.x; x <= max.x; x += PITCH) {
      const p = surface.knot(x, z);
      if (p.field <= 0 || p.forest <= 0 || p.wet <= 4 || p.sea <= 35 ||
          !modernRussianGround(lookup(p))) return false;
    }
  const center = colour(centreKnot);
  const point = (p: XZ) => colour(surface.knot(min.x + p.x, min.z + p.z));
  let differences = 0;
  for (let z = infill; z < PAGE_SIZE; z += 2 * infill)
    for (let x = infill; x < PAGE_SIZE; x += 2 * infill) {
      const u = x - half, v = z - half;
      const radial = Math.max(Math.abs(u), Math.abs(v)) / half;
      const vertical = Math.abs(u) >= Math.abs(v);
      // Inside the old triangle, first interpolate along its 4 m side,
      // then back to the centre. This is the actual fan colour, not an
      // unrelated distance heuristic or a texture sample.
      const edgeX = vertical ? (u < 0 ? 0 : PAGE_SIZE) : half + u / radial;
      const edgeZ = vertical ? half + v / radial : (v < 0 ? 0 : PAGE_SIZE);
      const along = Math.max(0, Math.min(PAGE_SIZE, vertical ? edgeZ : edgeX));
      const base = Math.min(PAGE_SIZE - PITCH, Math.floor(along / PITCH) * PITCH);
      const fraction = (along - base) / PITCH;
      const a = point(vertical ? {x: edgeX, z: base} : {x: base, z: edgeZ});
      const b = point(vertical ? {x: edgeX, z: base + PITCH} : {x: base + PITCH, z: edgeZ});
      const native = point({x,z});
      const delta = (channel: keyof Colour) => native[channel] -
        ((1 - radial) * center[channel] + radial * ((1 - fraction) * a[channel] + fraction * b[channel]));
      if (delta("r") ** 2 + delta("g") ** 2 + delta("b") ** 2 >= 0.045 ** 2 && ++differences >= 2)
        return true;
    }
  return false;
}

/** @param bounds - One eligible owner with an already proved constant height.
 * @param surface - Same native lattice as the adjoining survey.
 * @param emit - Add one render triangle using the ordinary stock vertex path.
 * Adds only an interior pigment grid and a zipper (normally 16 m, or 8 m
 * for an intersecting, already signed park island), retaining every
 * original 4 m boundary vertex and height. Boundary normals, order-independent
 * colour, collision, picking and texture policy remain the caller's. */
export function flatHorizonGround(
  bounds: Bounds,
  surface: LandSurface,
  emit: (a: Knot, b: Knot, c: Knot) => void,
  infill = districtInfill(),
) {
  const at = (x: number, z: number) => surface.knot(bounds.min.x + x, bounds.min.z + z);
  // Each clockwise side emits its own strip. The inner vertices are
  // shared with the next strip and the interior grid via the native knots.
  const side = (orient: (along: number, inside: number) => Knot) => {
    for (let j = 0; j < PAGE_SIZE; j += infill) {
      // Extend the interior square's corners to the exact outer corners.
      // There is no diagonal seam or extra duplicate corner triangle.
      const from = Math.max(infill, j), to = Math.min(PAGE_SIZE - infill, j + infill);
      const a = orient(from, infill);
      for (let k = j; k < j + infill; k += PITCH)
        emit(a, orient(k, 0), orient(k + PITCH, 0));
      if (to > from) emit(a, orient(j + infill, 0), orient(to, infill));
    }
  };
  side((u, v) => at(v, u));
  side((u, v) => at(u, PAGE_SIZE - v));
  side((u, v) => at(PAGE_SIZE - v, PAGE_SIZE - u));
  side((u, v) => at(PAGE_SIZE - u, v));
  for (let z = infill; z < PAGE_SIZE - infill; z += infill)
    for (let x = infill; x < PAGE_SIZE - infill; x += infill) {
      const a = at(x, z), b = at(x, z + infill), c = at(x + infill, z), d = at(x + infill, z + infill);
      emit(a, b, c);
      emit(c, b, d);
    }
}
