import type { FractureComponent, FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, offset, sub, unit } from "./geometry";
import { expose, pigment } from "./debris";
import type { SectionStock } from "./projection";
import type { Cut, Stamp } from "./section";
import type { Page } from "./survey";
import { SolidWitnesses, voidPlanes, type Boundary } from "./witness";

/** One real cut edge. Never include a triangle's untouched diagonal. */
type Segment = readonly [Vec3, Vec3];
interface Line {
  readonly start: number;
  readonly end: number;
  readonly gradient: number;
  readonly height: number;
}

/** @param path - Convex cap polygon, in the assembly frame.
 * @param plane - Keep the negative half-space.
 * @returns Intersection, preserving orientation; all joints are affine. */
function clip(path: Vec3[], [base, axis]: Boundary) {
  if (!path.length) return path;
  const result: Vec3[] = [];
  let a = at(path, path.length - 1),
    da = dot(sub(a, base), axis);
  for (const b of path) {
    const db = dot(sub(b, base), axis);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) result.push(offset(a, sub(b, a), da / (da - db)));
    if (db <= 0) result.push(b);
    a = b;
    da = db;
  }
  return result;
}

/** Split a single cutter face into strips at the measured boundary segments.
 * No general-purpose solid is stored, and no diagonal is drawn between
 * unrelated pieces just because their endpoints surround an opening. */
class Surface {
  private readonly u: Vec3;
  private readonly v: Vec3;
  private readonly lines: Line[] = [];
  private readonly events: number[] = [];
  private low = Infinity;
  private high = -Infinity;
  private readonly epsilon: number;

  constructor(
    private readonly origin: Vec3,
    axis: Vec3,
    radius: number,
    planes: readonly Boundary[],
    exclusions: readonly Boundary[],
  ) {
    this.epsilon = radius * 1e-7;
    // u × v points INTO the missing volume. The skin outside the crater
    // retains its own independent source winding and shading normals.
    this.u = unit(cross(axis, Math.abs(axis[1]) < 0.85 ? [0, 1, 0] : [0, 0, 1]));
    this.v = cross(this.u, axis);
    const reach = 2 * radius;
    let path = [
      this.point(-reach, -reach),
      this.point(reach, -reach),
      this.point(reach, reach),
      this.point(-reach, reach),
    ];
    for (const plane of planes) path = clip(path, plane);
    if (path.length < 3) return;
    const edge = (a: Vec3, b: Vec3) => {
      this.segment([a, b]);
    };
    for (const [i, a] of path.entries()) edge(a, at(path, (i + 1) % path.length));
    // The two endpoints of each protected-volume boundary become strip
    // events too. The material witness rejects only its actual interior.
    for (const [base, n] of exclusions) {
      let first: Vec3 | undefined;
      for (const [i, a] of path.entries()) {
        const b = at(path, (i + 1) % path.length);
        const da = dot(sub(a, base), n),
          db = dot(sub(b, base), n);
        if (da <= 0 === db <= 0) continue;
        const p = offset(a, sub(b, a), da / (da - db));
        if (first) edge(first, p);
        else first = p;
      }
    }
    this.low = Math.min(...this.events);
    this.high = Math.max(...this.events);
  }

  private point(x: number, y: number) {
    return offset(offset(this.origin, this.u, x), this.v, y);
  }
  /** @param endpoints - Boundary in global coordinates. A vertical segment
   * is still an event, although it spans no nonzero scan interval. */
  segment([a, b]: Segment) {
    const p = sub(a, this.origin),
      q = sub(b, this.origin);
    const x = dot(p, this.u),
      y = dot(p, this.v),
      r = dot(q, this.u),
      s = dot(q, this.v);
    this.events.push(x, r);
    if (Math.abs(r - x) < this.epsilon) return;
    const gradient = (s - y) / (r - x);
    this.lines.push({
      start: Math.min(x, r),
      end: Math.max(x, r),
      height: y - gradient * x,
      gradient,
    });
  }

  /** @param stock - Combined single section draw.
   * @param volume - Measured material occupancy.
   * @returns Nothing. Each trapezoid is classified only between real edge
   * events. Crossing lines (e.g. projecting a sleeve into a sloped wall)
   * add an event as well, so extrapolating never inverts the trapezoid. */
  fill(stock: SectionStock, volume: SolidWitnesses) {
    if (this.low >= this.high) return;
    const { lines, events, epsilon } = this;
    const value = (line: Line, x: number) => line.height + x * line.gradient;
    lines.sort((a, b) => a.start - b.start);
    let count = 0;
    for (const [i, a] of lines.entries()) {
      for (let j = i + 1; j < lines.length; j++) {
        const b = at(lines, j);
        if (b.start >= a.end) break;
        if (++count > 200000 || events.length > 30000)
          throw new RangeError("Fracture section split budget exceeded");
        const x = (b.height - a.height) / (a.gradient - b.gradient);
        if (x > b.start + epsilon && x < Math.min(a.end, b.end) - epsilon) events.push(x);
      }
    }
    events.sort((a, b) => a - b);
    let current: Line[] = [];
    let k = 0,
      x = this.low;
    for (const end of events) {
      if (end <= x + epsilon || end > this.high + epsilon) continue;
      const mid = (x + end) / 2;
      while (k < lines.length && at(lines, k).start < mid) current.push(at(lines, k++));
      current = current.filter((l) => l.end > mid).sort((a, b) => value(a, mid) - value(b, mid));
      for (let i = 1; i < current.length; i++) {
        const bottom = at(current, i - 1),
          top = at(current, i);
        const low = value(bottom, mid),
          high = value(top, mid);
        if (high - low < epsilon) continue;
        const owner = volume.owner(this.point(mid, (high + low) / 2));
        if (!owner) continue;
        const a = this.point(x, value(bottom, x)),
          b = this.point(end, value(bottom, end));
        const c = this.point(end, value(top, end)),
          d = this.point(x, value(top, x));
        const color = pigment(owner);
        if (value(top, end) - value(bottom, end) > epsilon)
          stock.add(owner.part, color, a, b, c, owner.coreKind);
        if (value(top, x) - value(bottom, x) > epsilon)
          stock.add(owner.part, color, a, c, d, owner.coreKind);
        if (stock.positions.length > 450000)
          throw new RangeError("Fracture lining budget exceeded");
      }
      x = end;
    }
  }
}

/** A common cutter boundary for an opted-in continuous core. Different
 * skin IDs still drive their own dents, section colour and debris. */
export class SolidSection {
  private readonly edges: Segment[][];
  private readonly fallback: { cut: Cut; owner: FractureComponent }[] = [];
  private count = 0;
  constructor(readonly stamp: Stamp) {
    this.edges = stamp.planes.map(() => []);
  }

  /** @param cut - Clipped intersecting face, including earlier sections.
   * @param owner - Physical profile of this specific plate.
   * @param original - Only original, isolated sheets may need a thin rim. */
  collect(cut: Cut, owner: FractureComponent, original: boolean) {
    if (original) this.fallback.push({ cut, owner });
    const { inside } = cut,
      s = this.stamp;
    const epsilon = s.radius * 1e-7;
    for (const [i, a] of inside.entries()) {
      const b = at(inside, (i + 1) % inside.length);
      const p = sub(a.p, s.point),
        q = sub(b.p, s.point);
      for (const [j, plane] of s.planes.entries()) {
        if (
          Math.abs(dot(p, plane.axis) - plane.limit) < epsilon &&
          Math.abs(dot(q, plane.axis) - plane.limit) < epsilon
        ) {
          if (++this.count > 18000) throw new RangeError("Fracture section edge budget exceeded");
          at(this.edges, j).push([a.p, b.p]);
        }
      }
    }
  }

  /** @param stock - Current edit, unpublished.
   * @param meshes - Current surviving draw geometry BEFORE this contact.
   * @param pages - Semantic bindings of those draws.
   * @param profiles - Indexed builder profiles.
   * @param dropped - Removed assemblies do not furnish material witnesses.
   * @param recipe - Opt-in section metadata, including negative spaces.
   * A through-cut therefore has walls but no end plate. A shallow cut has
   * a floor only where uncut material really continues beyond the cutter. */
  finish(
    stock: SectionStock,
    meshes: readonly GalleryMesh[],
    pages: readonly Page[][],
    profiles: ReadonlyMap<string, FractureComponent>,
    dropped: ReadonlySet<string>,
    recipe: FractureRecipe,
  ) {
    if (!this.count) return;
    const s = this.stamp;
    const planes = s.planes.map(
      ({ axis, limit }): Boundary => [offset(s.point, axis, limit), axis],
    );
    const excluded = voidPlanes(recipe.section?.clearances ?? []);
    const witnesses = new SolidWitnesses(meshes, pages, profiles, dropped, recipe, s);
    const start = stock.positions.length;
    for (const [index, plane] of planes.entries()) {
      const chart = new Surface(
        plane[0],
        plane[1],
        s.radius,
        planes.filter((other) => other !== plane),
        excluded,
      );
      for (const edge of at(this.edges, index)) chart.segment(edge);
      chart.fill(stock, witnesses);
    }
    // Open sheets have no measured opposing skin. Return a local lip,
    // never a generic cap stretched across an unverified void.
    if (stock.positions.length === start)
      for (const { cut, owner } of this.fallback) expose(stock, cut, owner, true);
  }
}
