import type { SiteFrontier } from "../../site/frontier";
import type { Cell } from "../../site/model";
import { issuedStreetRibbons } from "../../site/regions/materialization";
import { roadSection } from "../../site/road-profile";
import { hasFootways, kerbWidth, pavingTint } from "./street-section";
import type { SitePoint } from "./stream";

/** @param field - Locally reopened, checked survey.
 * @param x - Signed column. @param z - Signed row.
 * @param mask - Independently observed road directions (+Z, +X, -Z, -X).
 * @returns The corner where a pair of full-width arms meet, or no substitution.
 * Callers separately exclude any station serving a physical frontage. A
 * transition to another grade, a smaller road or the retained survey is not
 * an opportunity to extend the larger envelope into someone else's land. */
export function ribbonCorner(
  field: SiteFrontier,
  x: number,
  z: number,
  mask: number,
): Cell | undefined {
  if (!issuedStreetRibbons(field)) return;
  // Exactly one of the two X bits and one of the two Z bits, no T-junctions.
  const sx = Number(!!(mask & 2)) - Number(!!(mask & 8));
  const sz = Number(!!(mask & 1)) - Number(!!(mask & 4));
  if (!sx || !sz || !hasFootways(field, x + sx, z) || !hasFootways(field, x, z + sz)) return;
  return [sx, sz];
}

// Miter a quarter-turn against five unit normals. The first pair is (1,0)
// and (12/13,5/13); the middle normal is (1,1)/sqrt(2). Their consecutive
// intersections give the vertices below without any angle quantization.
// The first and last segments are *tangent* to the incoming arms, not
// chords through sampled endpoints. Every band is a true parallel offset
// of the same piecewise-linear axis and has constant perpendicular width.
const u = (13 - 5 * Math.SQRT2) / 7,
  v = Math.SQRT2 - u;
const rays: readonly Cell[] = [
  [1, 0],
  [1, 1 / 5],
  [u, v],
  [v, u],
  [1 / 5, 1],
  [0, 1],
];
type Kind = keyof typeof pavingTint;
interface Strip {
  readonly part: string;
  readonly tint: number;
  readonly points: readonly SitePoint[];
}

/** @param pitch - Physical width of one authorized station.
 * @param x - Signed column. @param z - Signed row.
 * @param y - Verified constant path elevation, including the surface lift.
 * @param corner - Interior corner of the two approaching edges.
 * @param add - Receives disjoint upward-wound stone panels. No renderer data.
 *
 * Use the inscribed bend of radius pitch/2. Both outer sides then still fit
 * the local half-pitch square: every component of every ray is in [0,1].
 * The inner sidewalk contracts to a true fan at the corner. A duplicated
 * zero-area quad there would be dropped by the native contact cook. Keep
 * both halves of the centre band so the endpoint partition matches the
 * adjacent station: verge, kerb, half-path, half-path, kerb, verge.
 */
export function ribbonPanels(
  pitch: number,
  x: number,
  z: number,
  y: number,
  corner: Cell,
  add: (p: Strip) => void,
): void {
  const [sx, sz] = corner,
    radius = pitch / 2,
    half = roadSection(pitch).pathHalf;
  const bands: readonly (readonly [Kind, number, number])[] = [
    ["walk", -radius, -half - kerbWidth],
    ["kerb", -half - kerbWidth, -half],
    ["lane", -half, 0],
    ["lane", 0, half],
    ["kerb", half, half + kerbWidth],
    ["walk", half + kerbWidth, radius],
  ];
  // For the cardinal chart ends use the literal lateral offsets. Even a
  // near-zero residual from r-(r+w) must not shift a signed cut.
  const point = (ray: Cell, w: number): SitePoint => {
    const projection = (q: number) => (q === 1 ? -w : radius - (radius + w) * q);
    return [sx * projection(ray[0]), y, sz * projection(ray[1])];
  };
  for (let i = 1; i < rays.length; i++) {
    const a = rays[sx === sz ? i - 1 : i],
      b = rays[sx === sz ? i : i - 1];
    if (!a || !b) throw Error("Missing street bend angle");
    for (const [j, [kind, lo, hi]] of bands.entries()) {
      const points =
        j === 0
          ? [point(a, lo), point(b, hi), point(a, hi)]
          : [point(a, lo), point(b, lo), point(b, hi), point(a, hi)];
      add({ part: ["street", "bend", kind, x, z, i, j].join("."), tint: pavingTint[kind], points });
    }
  }
}
