import type { Skyline, Point } from "./batches";
import type { Section, Lod } from "./controls";
import type { Finish } from "./stock";

/** x,y,z are the centre of the bearing surface, yaw is clockwise in degrees
 * from +Z towards +X. Coordinates below are local to its reserved envelope. */
export interface Mount {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}
/** Y in fractions of total height, X/Z diameters as a share of full width /
 * depth, lateral displacement as fractions of half extents. */
export type Station = readonly [y: number, r: number, x?: number, z?: number, depth?: number];

/** Normalize by the superellipse p-norm instead of powering tiny sine values.
 * Even very rectangular sections retain symmetric corners and exact axes.
 * @param a - Horizontal ray angle in radians. @param round - 0 slab to 100 round. */
export function corner(a: number, round: number) {
  const x = Math.cos(a),
    z = Math.sin(a),
    e = 2 + 12 * (1 - round / 100) ** 2;
  const s = (Math.abs(x) ** e + Math.abs(z) ** e) ** (-1 / e);
  return [x * s, z * s] as const;
}

/** Simple manifold component writer. Adjacent wall courses share the same
 * station, not a coincident lid. A separate outrigger can intersect its parent
 * shaft internally; this is an exterior presentation, not habitable CSG. */
export class Loft {
  private readonly c: number;
  private readonly s: number;
  public readonly sides: number;
  public readonly wall: Finish;
  public readonly panes: Finish;
  /** @param out - District material table. @param p - Complete profile.
   * @param site - Authored placement. @param lod - Detail for this component. */
  public constructor(
    public readonly out: Skyline,
    public readonly p: Section,
    public readonly site: Mount,
    public readonly lod: Lod,
  ) {
    const yaw = (site.yaw * Math.PI) / 180;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    const n = lod === 0 ? 24 : lod === 1 ? 12 : 8;
    this.sides = p.lip > 0 ? Math.round(n * 2.5) : n;
    this.wall = p.face > 68 ? "pale" : p.face > 32 ? "armour" : "steel";
    this.panes = p.stripe >= 57 ? "reed" : p.face > 56 ? "amber" : "visor";
  }
  /** @param u - Local fraction of half-width. @param y - Fraction of total height.
   * @param v - Local fraction of half-depth. @returns Metres in the district. */
  public point(u: number, y: number, v: number): Point {
    const x = (u * this.p.width) / 2,
      z = (v * this.p.depth) / 2;
    return [
      this.site.x + this.c * x + this.s * z,
      this.site.y + y * this.p.height,
      this.site.z + this.c * z - this.s * x,
    ];
  }
  /** @param path - Subassembly id.
   * @param start - First ring. @param pieces - Next rings paired to the incoming wall.
   * @param count - Number of sides. @param round - Roundness. @param lid - Roof cladding. */
  public stack(
    path: string,
    start: Station,
    pieces: readonly (readonly [string, Finish, Station])[],
    count = this.sides,
    round = this.p.radius,
    lid: Finish = this.wall,
  ) {
    const key = this.site.id + "." + path + ".";
    const vertices = Array.from({ length: count }, (_, i) =>
      corner((i * Math.PI * 2) / count, round),
    );
    const ring = ([y, r, x = 0, z = 0, d = r]: Station) =>
      vertices.map(([u, v]) => this.point(x + r * u, y, z + d * v));
    let current = start,
      lo = ring(start);
    const cap = (drawId: string, m: Finish, up: boolean) => {
      const d = this.out.draw(key + drawId, m);
      const centre = this.point(current[2] ?? 0, current[0], current[3] ?? 0);
      for (const [i, a] of lo.entries()) {
        const b = lo[(i + 1) % count];
        if (b) d.face(centre, up ? b : a, up ? a : b);
      }
    };
    // Foundations already rest on a separate terrain deck. A bottom at the
    // same Y would z-fight, so only close free-standing upper components.
    if (start[0] > 0) cap("underside", "slate", false);
    for (const [id, finish, next] of pieces) {
      const hi = ring(next),
        draw = this.out.draw(key + id, finish);
      const glazed = finish === "amber" || finish === "visor" || finish === "reed";
      const pitch = glazed ? this.p.pitch * (finish === "reed" ? 0.16 : 0.32) : 181,
        modulus = glazed ? this.p.module * (finish === "reed" ? 0.16 : 0.32) : 83;
      const rise = (next[0] - current[0]) * this.p.height;
      // Vertical walls get a true floor repeat. Conical roofs unfold by
      // radial run as well to avoid squashing the stock on near-flat seams.
      const length = Math.hypot(rise, Math.abs(next[1] - current[1]) * this.p.width * 0.5);
      const v0 = (current[0] * this.p.height) / pitch;
      const v1 = v0 + (glazed ? rise : length) / pitch;
      let u = this.p.phaseOffset * 0.01;
      for (const [i, a] of lo.entries()) {
        const j = (i + 1) % count,
          b = lo[j],
          c = hi[j],
          d = hi[i];
        if (!b || !c || !d) throw new RangeError("Incomplete station");
        const end = u + Math.hypot(a[0] - b[0], a[2] - b[2]) / modulus;
        draw.face(a, d, c, b, [u, v0, u, v1, end, v1, end, v0]);
        u = end;
      }
      lo = hi;
      current = next;
    }
    cap("roof", lid, true);
  }
}
