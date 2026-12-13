import { directions } from "../../site/lattice";
import { sitePathLiftM, type Cell, type SitePlacement } from "../../site/model";
import { roadClearance, roadSection } from "../../site/road-profile";
import { Stock, type SitePoint } from "./stream";
import { buildSiteStock, type SiteStockRegistry } from "./stock";

// One extra stone quadrilateral: 4 × (position + normal + colour + native
// position), 2 × 3 × 2 indices, all charged at their largest element width.
// Both pieces share the existing frontage.walk run in this owner.
export const angledFaceBytes = 4 * 52 + 2 * 24;
type Quad = readonly [SitePoint, SitePoint, SitePoint, SitePoint];

const midpoint = (p: SitePoint, q: SitePoint): SitePoint => [
  (p[0] + q[0]) / 2,
  p[1],
  (p[2] + q[2]) / 2,
];

/** The turns of both polygons must remain upward. The two midpoints define
 * the walking axis. Signed distance to either lateral edge is affine along
 * this segment. Keep the original infinite-line bound for existing plots;
 * finite turns have their own whole-access proof immediately below. */
function clear(q: Quad, finite = false) {
  const [a, b, c, d] = q;
  const ends = finite ? undefined : [midpoint(a, d), midpoint(b, c)];
  for (let i = 0; i < 4; i++) {
    const p = q[i],
      t = q[(i + 1) % 4],
      r = q[(i + 2) % 4];
    if (!p || !t || !r) return false;
    const x = t[0] - p[0],
      z = t[2] - p[2];
    const cross = (v: SitePoint) => z * (v[0] - p[0]) - x * (v[2] - p[2]);
    if (cross(r) <= 1e-6) return false;
    if (ends && i % 2 === 0 && ends.some((v) => cross(v) < roadClearance * Math.hypot(x, z)))
      return false;
  }
  return true;
}

// Parameterize each *finite* side. Its supporting line can pass through
// a perfectly good doorway behind the end of a short, skewed flare.
function apart(a: SitePoint, b: SitePoint, p: SitePoint) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2];
  const x = p[0] - a[0],
    z = p[2] - a[2];
  const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz)));
  return (x - t * dx) ** 2 + (z - t * dz) ** 2 >= (roadClearance + 1e-4) ** 2;
}

/** The strictly convex quads share exactly one reversed interior edge.
 * Each midpoint segment is inside its own polygon and lies on the other
 * side of that edge from the other polygon. Neither can cross a kerb.
 * Thus the closest pair of points of two planar segments includes an
 * endpoint (also for parallel sides). Compare BOTH legs to ALL four
 * finite sides, including distances around the inside of the bend.
 * @param throat - Door up to the common edge. @param outer - From it to the public lip. */
function clearTurn(throat: Quad, outer: Quad) {
  if (!clear(throat, true) || !clear(outer, true)) return false;
  const [a, b, c, d] = throat,
    [left, e, f, right] = outer;
  if (left !== b || right !== c) return false;
  const door = midpoint(a, d),
    bend = midpoint(b, c),
    lip = midpoint(e, f);
  const edge = (p: SitePoint, q: SitePoint) =>
    apart(p, q, door) &&
    apart(p, q, bend) &&
    apart(p, q, lip) &&
    apart(door, bend, p) &&
    apart(door, bend, q) &&
    apart(bend, lip, p) &&
    apart(bend, lip, q);
  return edge(a, b) && edge(d, c) && edge(b, e) && edge(c, f);
}

/** @param item - Cardinal pad, never a rotated receipt.
 * @param normal - Independently reconstructed street-facing normal.
 * @returns Signed sine and cosine in the local pad frame. Opposite street
 * sides may share a sweep; opposite slopes must never share an extremum. */
export function frontSweep(item: SitePlacement, normal: Cell): Cell {
  const [dx, dz] = directions[item.turn],
    length = Math.hypot(...normal);
  return [(normal[0] * dz - normal[1] * dx) / length, (normal[0] * dx + normal[1] * dz) / length];
}

/** Bounded, local-space projection evidence. No renderer hull or declared
 * floor area counts as a measured native facade. This object can be reused
 * only for the exact same already verified rigid prototype. */
export class FrontEnvelope {
  private walk: readonly SitePoint[] | undefined;
  private x = 0;
  private z = 0;
  private nose = -Infinity;
  private valid = true;
  private across = 0;
  private back = Infinity;
  private front = -Infinity;

  /** @param sweep - Optional direction specific to this checked prototype and pad. */
  constructor(private readonly sweep?: Cell) {}

  /** @param points - Referenced native face vertices in the unrotated building frame.
   * @param approach - Internal verified access emission, not a copied part name. */
  add(points: readonly SitePoint[], approach?: true) {
    if (approach) {
      if (this.walk) this.valid = false;
      this.walk = points;
      return;
    }
    for (const [x, , z] of points) {
      this.x = Math.max(this.x, Math.abs(x));
      this.z = Math.max(this.z, Math.abs(z));
      this.nose = Math.max(this.nose, z);
      if (this.sweep) {
        // A chimneypot may define the maximum Z while a separate eave
        // defines maximum X. Their imaginary corner need not fit. Each
        // coordinate is affine on every emitted render/contact triangle,
        // so four support values enclose its complete interior. Observe all
        // faces during the already charged native pass, not a second build.
        const [sin, cos] = this.sweep;
        const u = x * cos + z * sin,
          v = z * cos - x * sin;
        this.across = Math.max(this.across, Math.abs(u));
        this.back = Math.min(this.back, v);
        this.front = Math.max(this.front, v);
      }
    }
  }

  /** @param item - Original dry cardinal reservation. @param pitch - Its metre scale.
   * @param normal - Native heading, independent of the pad's frontage direction.
   * @returns A bounded, repeatable inward-collar-preserving displacement.
   * Measure the actual rotated exterior before selecting a shift. The two
   * fallback scales accommodate short entrance throats; no shape is squashed
   * to manufacture a nearer house. The original centred pose stays available.
   * Only the explicit inset sidewalk provider can request this measurement. */
  advance(item: SitePlacement, pitch: number, normal: Cell): number | undefined {
    const [dx, dz] = directions[item.turn];
    const distance = Math.hypot(...normal);
    const reach =
      (this.z * (normal[0] * dx + normal[1] * dz) +
        this.x * Math.abs(normal[0] * dz - normal[1] * dx)) /
      distance;
    // Leave a 20 cm measured keep-out inside the authorised pad. The
    // external dry shoulder is unchanged and is never used as footprint.
    // Preserve every legacy setback when its centered box already fits.
    // A newly admitted exterior may spend only its actual forward slack.
    const depth = (item.depth * pitch) / 2;
    const limit = this.sweep && reach > depth ? this.front : reach;
    const available = Math.floor(1000 * Math.min(6, depth - limit - 0.2));
    for (const scale of [1, 2, 4]) {
      const mm = Math.floor(available / scale);
      if (mm >= 50 && this.joint(item, pitch, normal, mm)) return mm;
    }
    return;
  }

  /** @param item - Cardinal pad and measured street direction.
   * @param pitch - Real station span. @param normal - Reconstructed metric bearing.
   * @param advanceMm - Actual translation toward the cardinal landing, not the diagonal normal.
   * @returns Two level quads in **pad** space. First retain a narrower strip
   * inside the provider's certified walk, directly out of the measured doorway.
   * Turn only beyond the most forward native vertex. That half-space proof
   * excludes every facade triangle and projection, even above head height. */
  joint(
    item: SitePlacement,
    pitch: number,
    normal: Cell,
    advanceMm = 0,
  ): readonly [Quad, Quad] | undefined {
    if (!this.valid || !this.walk || this.walk.length !== 4 || !Number.isFinite(this.nose)) return;
    const [a, b, c, d] = this.walk;
    if (!a || !b || !c || !d) return;
    const [sin, cos] = frontSweep(item, normal);
    if (!Number.isSafeInteger(advanceMm) || advanceMm < 0 || advanceMm > 6000) return;
    const shift = advanceMm / 1000;
    const width = (item.width * pitch) / 2,
      depth = (item.depth * pitch) / 2;
    if (!(cos > 0) || !sin) return;
    const hullDepth = this.z * cos + this.x * Math.abs(sin);
    const outside = this.x * cos + this.z * Math.abs(sin) > width || hullDepth > depth;
    if (!outside && hullDepth > depth - shift) return;
    if (outside) {
      // Only a formerly unplaceable centered hull can use the new test.
      // Do not move a rear overhang into compliance or use the dry collar.
      // Keep 0.1 mm in hand for the final page-relative Float32 conversion.
      const margin = 1e-4;
      if (
        !this.sweep ||
        this.sweep[0] !== sin ||
        this.sweep[1] !== cos ||
        !(
          this.across <= width - margin &&
          this.back >= -depth + margin &&
          this.front + shift <= depth - margin
        )
      )
        return;
    }
    const half = roadSection(pitch).pathHalf,
      inner = d[0],
      y = sitePathLiftM;
    if (
      a[0] !== -inner ||
      a[2] !== d[2] ||
      b[0] !== -half ||
      c[0] !== half ||
      b[2] !== depth ||
      c[2] !== depth ||
      this.walk.some((q) => q[1] !== y) ||
      inner > half ||
      inner < roadClearance
    )
      return;
    const stop = Math.max(a[2], this.nose) + 0.025;
    if (stop + 0.025 > cos * (depth - shift) - Math.abs(sin) * half) return;
    const turn = (x: number, z: number): SitePoint => [
      x * cos + z * sin,
      y,
      z * cos - x * sin + shift,
    ];
    const left = turn(-inner, stop),
      right = turn(inner, stop);
    const throat: Quad = [turn(a[0], a[2]), left, right, turn(d[0], d[2])],
      outer: Quad = [left, b, c, right];
    if (
      !(outside ? clearTurn(throat, outer) : clear(throat) && clear(outer)) ||
      throat.some(([u, , v]) => Math.abs(u) > width || Math.abs(v) > depth)
    )
      return;
    return [throat, outer];
  }
}

/** @param pad - Existing signed station frame, not the building rotation.
 * @param item - Measured native exterior reservation. @param pitch - Metres per station.
 * @param normal - Authorized outward metric vector, including its global quadrant.
 * @param variant - Immutable prototype draw. @param stock - Locally installed stock.
 * @param advanceMm - Checked native setback adjustment. The landing itself does not move.
 * @param support - Local permission for actual support of a measured street frontage.
 * Do not rotate or substitute a prebuilt renderer mesh. Project the very same
 * native construction at its actual new bearing and preserve normal directions.
 * Only the two-part, provider-authorized landing is deferred until its complete
 * native envelope has been observed. */
export function buildAngledStock(
  pad: Stock,
  item: SitePlacement,
  pitch: number,
  normal: Cell,
  variant: number,
  stock: SiteStockRegistry,
  advanceMm?: number,
  support = false,
): void {
  const origin = advanceMm === undefined ? pad.origin : pad.point([0, 0, advanceMm / 1000]);
  const actual = new Stock(pad.mesh, pad.owner, origin, Math.atan2(normal[0], normal[1]));
  const envelope = new FrontEnvelope(support ? frontSweep(item, normal) : undefined);
  let swatch: number | undefined;
  const rotate = ([x, y, z]: SitePoint): SitePoint => [
    actual.cos * x + actual.sin * z,
    y,
    actual.cos * z - actual.sin * x,
  ];
  const local = new Stock(
    {
      detail: pad.mesh.detail,
      face(owner, part, material, tint, points, normals, colours, approach, optical, solid) {
        envelope.add(points, approach);
        if (approach) {
          if (part !== "frontage.walk" || material !== "stone" || owner !== item.id)
            throw Error("Invalid native entrance");
          swatch = tint;
          return;
        }
        pad.mesh.face(
          owner,
          part,
          material,
          tint,
          points.map((p) => actual.point(p)),
          normals?.map(rotate),
          colours,
          undefined,
          optical,
          solid,
        );
      },
    },
    item.id,
    [0, 0, 0],
  );
  buildSiteStock(local, item, item.width * pitch, item.depth * pitch, variant, stock, true);
  if (advanceMm !== undefined && envelope.advance(item, pitch, normal) !== advanceMm)
    throw Error("Unverified native front displacement");
  const link = envelope.joint(item, pitch, normal, advanceMm);
  if (swatch === undefined || !link) throw Error("Unverified metric entrance");
  for (const quad of link)
    pad.mesh.face(
      item.id,
      "frontage.walk",
      "stone",
      swatch,
      quad.map((p) => pad.point(p)),
      undefined,
      undefined,
      true,
    );
}
