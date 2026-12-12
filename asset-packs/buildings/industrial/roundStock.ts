import type { Draft, Finish, V } from "../houses/draft";
import type { Bearing } from "./plan";

/** A reusable section of a surface of revolution. Every face is a planar
 * trapezoid between two similar polygons. Shared meridians prevent light
 * cracks between collars, belts and the cylindrical shell. */
export class Drum {
  /** Cardinal vertices are retained on all LODs, keeping the envelope fixed. */
  readonly sides: number;
  /** @param d - Current display level. @param id - Assembly owner.
   * @param x - Centre across the service yard. @param z - Depth datum.
   * @param bearings - Stable physical stock used by the reference pass. */
  constructor(
    readonly d: Draft,
    readonly id: string,
    readonly x: number,
    readonly z: number,
    private readonly bearings: Bearing[],
  ) {
    this.sides = d.level === 0 ? 24 : d.level === 1 ? 12 : 8;
  }
  /** @param i - Fractional longitude station. @param y - Height.
   * @param r - Radius. @returns Site point, starting at the east seam. */
  at(i: number, y: number, r: number): V {
    const a = (2 * Math.PI * i) / this.sides;
    return [this.x + r * Math.cos(a), y, this.z + r * Math.sin(a)];
  }
  /** @param name - Relative component key. @param type - Registered type.
   * @param paint - Shared draw role. @param y - Lower section elevation.
   * @param h - Rise. @param r - Foot radius. @param top - Radius at the upper seam.
   * @param cap - Close the upper seam with a convex polygon.
   * @param inside - Reverse the wall normals for the visible bore of a chimney. */
  shell(
    name: string,
    type: string,
    paint: Finish,
    y: number,
    h: number,
    r: number,
    top = r,
    cap = false,
    inside = false,
  ) {
    const id = this.id + name,
      options = { parent: this.id };
    const path: V[] = [];
    for (let i = 0; i < this.sides; i++) {
      const [nx, , nz] = this.at(i + 0.5, 0, inside ? -1 : 1);
      const end = this.at(i, y + h, top);
      this.d.face(
        id,
        type,
        paint,
        [nx - this.x, 0, nz - this.z],
        [this.at(i, y, r), this.at(i + 1, y, r), this.at(i + 1, y + h, top), end],
        options,
      );
      path.push(end);
    }
    if (cap) this.d.face(id, type, paint, [0, 1, 0], path, options);
  }
  /** @param key - Physical feature relative to the drum assembly.
   * @param y - Base. @param height - Contact height. @param radius - Protected radius.
   * Five symmetric strips inscribe each proxy. The half-width is evaluated
   * at the outer edge of a strip, so a square tank corner cannot block a path.
   * Rounded roof trim and raised inspection lips are intentionally non-contact. */
  contact(key: string, y: number, height: number, radius: number) {
    if (this.d.level) return;
    // The apothem of the reference 24-gon is a safe radius in any direction.
    const r = radius * Math.cos(Math.PI / this.sides),
      dz = (1.96 * r) / 5;
    for (let j = -2; j <= 2; j++) {
      const edge = (Math.abs(j) + 0.5) * dz;
      this.bearings.push({
        id: this.id + key,
        center: [this.x, y + height / 2, this.z + j * dz],
        size: [2 * Math.sqrt(r * r - edge * edge), height, dz],
      });
    }
  }
}

/** @param d - Current schedule. @param parent - Pipe rack owner.
 * @param key - Service-line address. @param role - Pipe coating.
 * @param from - Pipe centre at the inlet in metres. @param length - Axial run.
 * @param radius - Outside radius in metres. @param axis - East run, vertical riser or wall tie-in.
 * A branch and its riser share a slot. Axial box proxies are supplied separately. */
export function pipe(
  d: Draft,
  parent: string,
  key: string,
  role: Finish,
  from: V,
  length: number,
  radius: number,
  axis: 0 | 1 | 2,
) {
  const n = d.level === 0 ? 12 : d.level === 1 ? 8 : 4;
  const [x, y, z] = from;
  const pt = (i: number, t: number): V => {
    const a = (i * 2 * Math.PI) / n,
      u = Math.cos(a) * radius,
      v = Math.sin(a) * radius;
    return axis === 0
      ? [x + t, y + u, z + v]
      : axis === 1
        ? [x + u, y + t, z + v]
        : [x + u, y + v, z + t];
  };
  const dir: V = axis === 0 ? [1, 0, 0] : axis === 1 ? [0, 1, 0] : [0, 0, 1];
  const opts = { parent },
    id = parent + key,
    type = key.includes(".joint") ? "PipeCoupling" : "PipeRun";
  const ring = Array.from({ length: n }, (_, i) => pt(i, 0));
  for (let i = 0; i < n; i++) {
    const [a, b, c] = pt(i + 0.5, 0);
    d.face(
      id,
      type,
      role,
      [a - x, b - y, c - z],
      [pt(i, 0), pt(i + 1, 0), pt(i + 1, length), pt(i, length)],
      opts,
    );
  }
  d.face(id, type, role, [-dir[0], -dir[1], -dir[2]], ring, opts);
  d.face(
    id,
    type,
    role,
    dir,
    ring.map((_, i) => pt(i, length)),
    opts,
  );
}
