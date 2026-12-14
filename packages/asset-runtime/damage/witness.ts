import type { FractureComponent, FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, sub, vertex } from "./geometry";
import type { Page } from "./survey";
import type { Stamp } from "./section";

/** Oriented height witnesses from the live pre-edit mesh, not the intact
 * provider. This matters after a bend, an older recess or an island loss. */
interface Witness {
  readonly part: FractureComponent;
  readonly a: Vec3;
  readonly u: Vec3;
  readonly v: Vec3;
  /** Signed inverse of the projected area determinant; negative faces upwards. */
  readonly inv: number;
}

type Box = NonNullable<NonNullable<FractureRecipe["section"]>["clearances"]>[number];
export type Boundary = readonly [origin: Vec3, normal: Vec3];
const axes: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Six real clipping planes per protected void. Splitting the candidate
 * faces here, rather than accepting/rejecting entire triangles by centroid,
 * preserves a narrow opening even inside a much larger crater. */
export function voidPlanes(boxes: readonly Box[]): Boundary[] {
  return boxes.flatMap(({ min, max }) =>
    axes.flatMap((axis): Boundary[] => [
      [min, axis],
      [max, axis],
    ]),
  );
}

/** Short lived spatial index in the footprint of ONE cutter. Y is the
 * assembly's up axis, not the contact normal. A vertical measurement needs
 * both the near and the remote skin, even for a small shallow contact. */
export class SolidWitnesses {
  private readonly bins = new Map<number, Witness[]>();
  private readonly boxes: readonly Box[];
  private readonly lowX: number;
  private readonly lowZ: number;
  private readonly density: number;
  private readonly epsilon: number;
  private visits = 0;

  constructor(
    meshes: readonly GalleryMesh[],
    pages: readonly Page[][],
    profiles: ReadonlyMap<string, FractureComponent>,
    dropped: ReadonlySet<string>,
    recipe: FractureRecipe,
    stamp: Stamp,
  ) {
    this.boxes = recipe.section?.clearances ?? [];
    this.epsilon = recipe.scale * 1e-7;
    // The cutter's conservative local box is wider than any accepted
    // irregular radial plane. Bins contain references, not vertex copies.
    const span = stamp.radius * 4;
    this.lowX = stamp.point[0] - span / 2;
    this.lowZ = stamp.point[2] - span / 2;
    this.density = 16 / span;
    let entries = 0;
    for (const [i, list] of pages.entries()) {
      const m = at(meshes, i);
      for (const page of list) {
        const part = profiles.get(page.range.part);
        if (
          !part?.solid ||
          dropped.has(part.part) ||
          page.hi[0] < this.lowX ||
          page.lo[0] > this.lowX + span ||
          page.hi[2] < this.lowZ ||
          page.lo[2] > this.lowZ + span
        )
          continue;
        for (let k = page.first; k < page.end; k += 3) {
          const a = vertex(m, k),
            b = vertex(m, k + 1),
            c = vertex(m, k + 2);
          const x0 = Math.max(0, this.col(Math.min(a[0], b[0], c[0]))),
            x1 = Math.min(15, this.col(Math.max(a[0], b[0], c[0])));
          const z0 = Math.max(0, this.row(Math.min(a[2], b[2], c[2]))),
            z1 = Math.min(15, this.row(Math.max(a[2], b[2], c[2])));
          if (x1 < x0 || z1 < z0) continue;
          const u = sub(b, a),
            v = sub(c, a),
            normal = cross(u, v);
          if (Math.abs(normal[1]) <= 1e-10 * Math.hypot(...normal)) continue;
          const witness = { a, u, v, inv: -1 / normal[1], part };
          for (let z = z0; z <= z1; z++)
            for (let x = x0; x <= x1; x++) {
              const key = z * 16 + x,
                bin = this.bins.get(key) ?? [];
              if (++entries > 480000) throw new RangeError("Fracture witness budget exceeded");
              bin.push(witness);
              this.bins.set(key, bin);
            }
        }
      }
    }
  }

  private col(x: number) {
    return Math.floor((x - this.lowX) * this.density);
  }
  private row(z: number) {
    return Math.floor((z - this.lowZ) * this.density);
  }
  /** @param p - A sample strictly between consecutive section boundaries.
   * @returns The nearest participating owner if both sides enclose stock.
   * Consecutive coatings with the same orientation are a single crossing,
   * not alternating solid/air. An unpaired open sheet never proves a volume. */
  owner(p: Vec3): FractureComponent | undefined {
    for (const { min, max } of this.boxes)
      if (
        p[0] >= min[0] &&
        p[0] <= max[0] &&
        p[1] >= min[1] &&
        p[1] <= max[1] &&
        p[2] >= min[2] &&
        p[2] <= max[2]
      )
        return;
    const bin = this.bins.get(this.row(p[2]) * 16 + this.col(p[0]));
    if (!bin) return;
    this.visits += bin.length;
    if (this.visits > 6000000) throw new RangeError("Fracture section query budget exceeded");
    let lower = -Infinity,
      upper = Infinity,
      lastOut = -Infinity,
      nextIn = Infinity;
    let down: FractureComponent | undefined, up: FractureComponent | undefined;
    for (const { a, u, v, inv, part } of bin) {
      const x = p[0] - a[0],
        z = p[2] - a[2];
      const b = (x * v[2] - z * v[0]) * inv;
      if (b < -1e-8 || b > 1 + 1e-8) continue;
      const c = (z * u[0] - x * u[2]) * inv;
      if (c < -1e-8 || b + c > 1 + 1e-8) continue;
      const y = a[1] + u[1] * b + v[1] * c;
      if (inv > 0) {
        if (y <= p[1] && y > lower) {
          lower = y;
          down = part;
        }
        if (y > p[1] && y < nextIn) nextIn = y;
      } else {
        if (y >= p[1] && y < upper) {
          upper = y;
          up = part;
        }
        if (y < p[1] && y > lastOut) lastOut = y;
      }
    }
    if (!up || !down || upper - lower < this.epsilon) return;
    // A cap facing out below the sample, followed by an inward face above,
    // identifies a true gap (including an earlier cut) between two solids.
    if (lastOut > lower + this.epsilon && nextIn < upper - this.epsilon) return;
    return upper - p[1] < p[1] - lower ? up : down;
  }
}
