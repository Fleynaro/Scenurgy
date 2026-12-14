import type { FractureComponent, FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, sub, unit, vertex } from "./geometry";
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
  /** An older cut may straddle two owners. Never filter it as an insert. */
  readonly exposed: boolean;
}

type Box = NonNullable<NonNullable<FractureRecipe["section"]>["clearances"]>[number];
export type Boundary = readonly [origin: Vec3, normal: Vec3];
const axes: Basis = [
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

type Basis = readonly [Vec3, Vec3, Vec3];
type CrossCheck = (point: Vec3, member: FractureComponent) => boolean;
const local = (p: Vec3, basis: Basis): Vec3 =>
  basis === axes ? p : [dot(p, basis[0]), dot(p, basis[1]), dot(p, basis[2])];

/** Support interval of a page on one arbitrary projection axis. No
 * allocation of eight transformed box corners for every measurement. */
function outside({ lo, hi }: Page, [x, y, z]: Vec3, min: number, span: number): boolean {
  const low = x * (x < 0 ? hi : lo)[0] + y * (y < 0 ? hi : lo)[1] + z * (z < 0 ? hi : lo)[2];
  const high = x * (x < 0 ? lo : hi)[0] + y * (y < 0 ? lo : hi)[1] + z * (z < 0 ? lo : hi)[2];
  return high < min || low > min + span;
}

interface Budget {
  entries: number;
  visits: number;
}

/** One height index, rotated for side witnesses. Preserving
 * handedness is essential: reflection would reverse inside and outside. */
class HeightIndex {
  private readonly bins = new Map<number, Witness[]>();
  private readonly lowX: number;
  private readonly lowZ: number;
  private readonly density: number;
  private readonly epsilon: number;
  private readonly composite: boolean;

  constructor(
    meshes: readonly GalleryMesh[],
    pages: readonly Page[][],
    profiles: ReadonlyMap<string, FractureComponent>,
    dropped: ReadonlySet<string>,
    recipe: FractureRecipe,
    stamp: Stamp,
    private readonly basis: Basis,
    private readonly budget: Budget,
  ) {
    const [horizontal, , vertical] = basis;
    this.composite = recipe.section?.composite === true;
    this.epsilon = recipe.scale * 1e-7;
    // The cutter's conservative local box is wider than any accepted
    // irregular radial plane. Bins contain references, not vertex copies.
    const span = stamp.radius * 4;
    this.lowX = dot(stamp.point, horizontal) - span / 2;
    this.lowZ = dot(stamp.point, vertical) - span / 2;
    this.density = 16 / span;
    for (const [i, list] of pages.entries()) {
      const m = at(meshes, i);
      for (const page of list) {
        const part = profiles.get(page.range.part);
        if (
          !part?.solid ||
          dropped.has(part.part) ||
          outside(page, horizontal, this.lowX, span) ||
          outside(page, vertical, this.lowZ, span)
        )
          continue;
        for (let k = page.first; k < page.end; k += 3) {
          const a = local(vertex(m, k), basis),
            b = local(vertex(m, k + 1), basis),
            c = local(vertex(m, k + 2), basis);
          const x0 = Math.max(0, this.col(Math.min(a[0], b[0], c[0]))),
            x1 = Math.min(15, this.col(Math.max(a[0], b[0], c[0])));
          const z0 = Math.max(0, this.row(Math.min(a[2], b[2], c[2]))),
            z1 = Math.min(15, this.row(Math.max(a[2], b[2], c[2])));
          if (x1 < x0 || z1 < z0) continue;
          const u = sub(b, a),
            v = sub(c, a),
            normal = cross(u, v);
          if (Math.abs(normal[1]) <= 1e-10 * Math.hypot(...normal)) continue;
          const witness = {
            a,
            u,
            v,
            inv: -1 / normal[1],
            part,
            exposed: m.detail?.kind === "section" || m.detail?.kind === "laminate",
          };
          for (let z = z0; z <= z1; z++)
            for (let x = x0; x <= x1; x++) {
              const key = z * 16 + x,
                bin = this.bins.get(key) ?? [];
              if (++budget.entries > 480000)
                throw new RangeError("Fracture witness budget exceeded");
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
  /** @param point - A sample strictly between consecutive section boundaries.
   * @param envelope - Recheck one independently closed volume on conflict.
   * @param enclosed - Lazily measured lateral faces. Never provided in
   * a reserved column, overhead cut, or recursive owner-only recheck.
   * @returns The nearest participating owner if both sides enclose stock.
   * Consecutive coatings with the same orientation are a single crossing,
   * not alternating solid/air. An unpaired open sheet never proves a volume. */
  probe(
    point: Vec3,
    envelope?: FractureComponent,
    enclosed?: CrossCheck,
  ): FractureComponent | "gap" | undefined {
    const p = local(point, this.basis);
    const bin = this.bins.get(this.row(p[2]) * 16 + this.col(p[0]));
    if (!bin) return;
    this.budget.visits += bin.length;
    if (this.budget.visits > 6000000)
      throw new RangeError("Fracture section query budget exceeded");
    let lower = -Infinity,
      upper = Infinity,
      lastOut = -Infinity,
      nextIn = Infinity;
    let down: FractureComponent | undefined, up: FractureComponent | undefined;
    let lowerExit: Witness | undefined, upperEntry: Witness | undefined;
    for (const face of bin) {
      const { a, u, v, inv, part, exposed } = face;
      if (envelope && part !== envelope && !exposed) continue;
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
        if (y > p[1] && y < nextIn) {
          nextIn = y;
          upperEntry = face;
        }
      } else {
        if (y >= p[1] && y < upper) {
          upper = y;
          up = part;
        }
        if (y < p[1] && y > lastOut) {
          lastOut = y;
          lowerExit = face;
        }
      }
    }
    // A cap facing out below the sample, followed by an inward face above,
    // identifies a true gap (including an earlier cut) between two solids.
    const outsideBelow = lastOut > lower + this.epsilon,
      outsideAbove = nextIn < upper - this.epsilon;
    if (outsideBelow && outsideAbove) {
      // A closed outer shell may be overlapped from above and below by
      // smaller *different* members. Their embedded end faces would erase
      // the entire strip between them. Recheck just the enclosing owner
      // on conflict, under the same work budget. One facing shell, a true
      // gap in that owner, or a previous excavation still fails closed.
      if (!envelope && this.composite && down && up) {
        // The nearer face can itself be the top of an embedded insert.
        // At most two candidates; neither may borrow the other's witness.
        if (this.probe(point, down) === down) return down;
        if (up !== down && this.probe(point, up) === up) return up;
        // An upright may be lofted straight into the lower deck, without
        // a duplicate hidden sole. Then the crown above the sample and
        // the landing below it suggest a void. The actual cap *and* both
        // side walls must belong to the named upright. Never vote away an
        // old scar, a gap in this owner, or a reserved through-passage.
        if (
          up.lateralStock &&
          up !== down &&
          enclosed &&
          lowerExit &&
          upperEntry &&
          !lowerExit.exposed &&
          !upperEntry.exposed &&
          lowerExit.part !== up &&
          upperEntry.part !== up &&
          enclosed(point, up)
        )
          return up;
      }
      return "gap";
    }
    if (envelope && (up !== envelope || down !== envelope || outsideBelow || outsideAbove)) return;
    if (!up || !down || upper - lower < this.epsilon) return;
    // An auxiliary bearing may resolve a vertical seam but must not
    // bridge two distant shells across a nearer back-facing surface.
    if (this.basis !== axes && (outsideBelow || outsideAbove)) return;
    return upper - p[1] < p[1] - lower ? up : down;
  }
}

/** A station can have a pair of side plates but no upward witness, e.g.
 * the vertical return of a recessed rim. Try independent transverse
 * measurements only for inconclusive samples; a proven void always wins.
 * All projections share one work budget and die with the edit. */
export class SolidWitnesses {
  private readonly boxes: readonly Box[];
  private readonly vertical: HeightIndex;
  private readonly transverse?: () => HeightIndex;
  private readonly enclosed?: CrossCheck;
  constructor(
    meshes: readonly GalleryMesh[],
    pages: readonly Page[][],
    profiles: ReadonlyMap<string, FractureComponent>,
    dropped: ReadonlySet<string>,
    recipe: FractureRecipe,
    stamp: Stamp,
  ) {
    this.boxes = recipe.section?.clearances ?? [];
    const budget = { entries: 0, visits: 0 };
    const make = (basis: Basis) =>
      new HeightIndex(meshes, pages, profiles, dropped, recipe, stamp, basis, budget);
    this.vertical = make(axes);
    const [x, y, z] = stamp.normal;
    // Only a side-facing contact can supply an additional lateral
    // measurement. For an overhead contact a missing ceiling is an
    // opening, not an excuse to span it between distant side walls.
    if (Math.max(Math.abs(x), Math.abs(z)) > Math.abs(y)) {
      // Follow the actual sweep, not the closest cardinal axis. On a
      // steeply swept pair a snapped ray can miss the opposing sheet.
      const tangent = unit(cross(stamp.normal, axes[1]));
      const side: Basis = [tangent, stamp.normal, cross(tangent, stamp.normal)];
      let saved: HeightIndex | undefined;
      const across = () => (saved ??= make(side));
      this.transverse = across;
      // A cap and two parallel skins can still be a tunnel. Confirm the
      // other two sides as well, in the plane perpendicular to the sweep.
      // Only the explicit upright path constructs this third index; its
      // pages and samples share the same bounded section work allowance.
      if (recipe.section?.composite) {
        let other: HeightIndex | undefined;
        this.enclosed = (point, member) =>
          across().probe(point, member) === member &&
          (other ??= make([stamp.normal, tangent, cross(stamp.normal, tangent)])).probe(
            point,
            member,
          ) === member;
      }
    }
  }
  /** @param p - Interior sample in assembly space.
   * @returns Local material only after proof on both sides. */
  owner(p: Vec3): FractureComponent | undefined {
    let protectedColumn = false;
    for (const { min, max } of this.boxes) {
      if (p[0] < min[0] || p[0] > max[0] || p[2] < min[2] || p[2] > max[2]) continue;
      if (p[1] >= min[1] && p[1] <= max[1]) return;
      // The roof or sole of a reserved channel must stand on its own
      // merits. A sideways span cannot establish the missing vertical
      // extent next to an intentionally absent ceiling or floor.
      protectedColumn = true;
    }
    const primary = this.vertical.probe(p, undefined, protectedColumn ? undefined : this.enclosed);
    if (primary === "gap") return;
    if (primary || protectedColumn || !this.transverse) return primary;
    const side = this.transverse().probe(p);
    return side === "gap" ? undefined : side;
  }
}
