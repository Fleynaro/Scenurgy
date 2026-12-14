import { parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";

/** Right-handed authoring coordinates in millimetres, Y up and +Z towards the operator. */
export type Point = Vec3;
/** Curved surfaces share the same chord counts. Even the octagonal far ring contains all axis extrema. */
export type Level = 0 | 1 | 2;
/** Material channels, not object styles. A recipe can mix any of these on the same article. */
export type Finish =
  | "shell"
  | "accent"
  | "rubber"
  | "steel"
  | "brass"
  | "copper"
  | "glass"
  | "dial"
  | "paper"
  | "wood"
  | "glow"
  | "ceramic"
  | "ink"
  | "screen"
  | "fabric";
/** Closed loop angles are in radians. Do not include both seam samples in an indexed ring. */
export const turn = 2 * Math.PI;
/** Vector sum. */
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Signed displacement. */
export const delta = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Scalar multiplication; also used for the single mm to metre conversion. */
export const mul = (a: Point, k: number): Point => [a[0] * k, a[1] * k, a[2] * k];
/** Right-handed cross product for winding and local tool frames. */
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** Reject a collapsed edge instead of manufacturing a meaningless unit normal. */
const unit = (a: Point): Point => {
  const length = Math.hypot(...a);
  if (!(length > 1e-10)) throw Error("Degenerate stock axis");
  return mul(a, 1 / length);
};
/** Pair of perpendicular vectors spanning the cap of a round bar; cross(u,v) points along its axis. */
function basis(axis: Point, hint: Point = [0, 1, 0]): readonly [Point, Point] {
  const candidate = cross(hint, axis);
  const u = unit(
    Math.hypot(...candidate) > 1e-6
      ? candidate
      : cross(Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], axis),
  );
  return [u, cross(axis, u)];
}
/** Triangle owner metadata lives with each material batch even after merging identical finishes. */
type Hit = SurfaceRange & { readonly part: string };
/** One growing buffer per active finish, never one draw per bolt, pin or key. */
export class Batch {
  /** Interleaved XYZ positions in metres. */
  private readonly p: number[] = [];
  /** Unit normals, split at every intended crease. */
  private readonly n: number[] = [];
  /** Triples of CCW indices. */
  private readonly i: number[] = [];
  /** Exact index range for each semantic component. */
  private readonly hits: Hit[] = [];
  constructor(
    private readonly scale: number,
    private readonly floor: number,
  ) {}
  /** Convert only at the boundary so small manufactured features retain double precision during design. */
  private vertex(v: Point, normal: Point): number {
    this.p.push(v[0] * this.scale, (v[1] - this.floor) * this.scale, v[2] * this.scale);
    this.n.push(...normal);
    return this.p.length / 3 - 1;
  }
  /** Preserve the surface address before adding more geometry to this material. */
  draw(id: LocalId, emit: (batch: Batch) => void): void {
    const firstIndex = this.i.length;
    emit(this);
    this.hits.push({ slot: id, part: id, firstIndex, indexCount: this.i.length - firstIndex });
  }
  /** Return both SDK and inspection projections sharing the same transferable buffers. */
  finish(stock: Finish): GeometryBatch & { readonly surfaces: readonly Hit[] } {
    return {
      id: parseLocalId(stock, "stock"),
      mapping: { kind: "triplanar", metresPerUnit: 0.1 },
      positions: Float32Array.from(this.p),
      normals: Float32Array.from(this.n),
      indices: this.p.length / 3 <= 65535 ? Uint16Array.from(this.i) : Uint32Array.from(this.i),
      surfaces: this.hits,
    };
  }
  /** The outward vector resolves winding even for mirrors. A curved patch
   * can supply exact normals without smoothing through a hard adjoining lip. */
  private face(
    out: Point,
    a: Point,
    b: Point,
    c: Point,
    d?: Point,
    normals?: readonly [Point, Point, Point, Point?],
  ): void {
    const normal = unit(out);
    const first = this.vertex(a, normals?.[0] ?? normal);
    this.vertex(b, normals?.[1] ?? normal);
    this.vertex(c, normals?.[2] ?? normal);
    const direction = cross(delta(b, a), delta(c, a));
    const forward = direction[0] * out[0] + direction[1] * out[1] + direction[2] * out[2] > 0;
    if (forward) this.i.push(first, first + 1, first + 2);
    else this.i.push(first, first + 2, first + 1);
    if (d) {
      this.vertex(d, normals?.[3] ?? normal);
      if (forward) this.i.push(first, first + 2, first + 3);
      else this.i.push(first, first + 3, first + 2);
    }
  }
  /** Intersect a cuboid with twelve edge planes and eight corner planes. Six main panels,
   * twelve bevel ribbons and eight corner triangles cost 44 triangles instead of a dense
   * rounded-cube grid. The optional rotation is around +Y, useful for flat tools and handles. */
  box(c: Point, size: Point, bevel: number, angle: number, fillet = 1): void {
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const rotate = ([x, y, z]: Point): Point => [cos * x - sin * z, y, sin * x + cos * z];
    const half = mul(size, 0.5);
    const r = Math.min(bevel, Math.min(...half) * 0.7);
    const axes = [0, 1, 2] as const;
    const signs = [-1, 1] as const;
    // Only authored bevels receive edge rolls. Project a barycentric grid
    // onto each corner octant; its boundary rays are exactly those of the
    // cylindrical edge strips, including after a panel rotation. Flat faces
    // stay two triangles, and neither the stock envelope nor its pivot moves.
    const roll = (s: Point, weights: Point): readonly [Point, Point] => {
      const n = unit([s[0] * weights[0], s[1] * weights[1], s[2] * weights[2]]);
      const base: Point = [s[0] * (half[0] - r), s[1] * (half[1] - r), s[2] * (half[2] - r)];
      return [add(c, rotate(add(base, mul(n, r)))), rotate(n)];
    };
    // Each bevel vertex lies on one original face. The other two coordinates are inset.
    const vertex = (axis: number, s: Point): Point =>
      add(
        c,
        rotate([
          (half[0] - (axis === 0 ? 0 : r)) * s[0],
          (half[1] - (axis === 1 ? 0 : r)) * s[1],
          (half[2] - (axis === 2 ? 0 : r)) * s[2],
        ]),
      );
    for (const k of axes)
      for (const sign of signs) {
        const corners = (a: number, b: number): Point =>
          k === 0 ? [sign, a, b] : k === 1 ? [b, sign, a] : [a, b, sign];
        this.face(
          rotate(corners(0, 0)),
          vertex(k, corners(-1, -1)),
          vertex(k, corners(1, -1)),
          vertex(k, corners(1, 1)),
          vertex(k, corners(-1, 1)),
        );
        if (r > 0)
          for (const side of signs) {
            const j = (k + 1) % 3;
            const a = corners(side, -1),
              b = corners(side, 1);
            if (fillet > 1) {
              const weight = (i: number): Point =>
                k === 0 ? [fillet - i, i, 0] : k === 1 ? [0, fillet - i, i] : [i, 0, fillet - i];
              for (let i = 0; i < fillet; i++) {
                const [p, np] = roll(a, weight(i)),
                  [q, nq] = roll(a, weight(i + 1));
                const [v, nv] = roll(b, weight(i + 1)),
                  [w, nw] = roll(b, weight(i));
                this.face(rotate(corners(side, 0)), p, q, v, w, [np, nq, nv, nw]);
              }
              continue;
            }
            this.face(
              rotate(corners(side, 0)),
              vertex(k, a),
              vertex(j, a),
              vertex(j, b),
              vertex(k, b),
            );
          }
      }
    if (r > 0)
      for (const x of signs)
        for (const y of signs)
          for (const z of signs) {
            const sign: Point = [x, y, z];
            if (fillet === 1) {
              this.face(rotate(sign), vertex(0, sign), vertex(1, sign), vertex(2, sign));
              continue;
            }
            const patch = (i: number, j: number) => roll(sign, [i, j, fillet - i - j]);
            for (let i = 0; i < fillet; i++)
              for (let j = 0; i + j < fillet; j++) {
                const [a, na] = patch(i, j),
                  [b, nb] = patch(i + 1, j),
                  [v, nv] = patch(i, j + 1);
                this.face(rotate(sign), a, b, v, undefined, [na, nb, nv]);
                if (i + j + 1 < fillet) {
                  const [d, nd] = patch(i + 1, j + 1);
                  this.face(rotate(sign), b, d, v, undefined, [nb, nd, nv]);
                }
              }
          }
  }
  /** Join two rectangular stations perpendicular to Z. The projection of each
   * outward normal includes the change in half width or height along the station
   * interval. This gives a true pressed wedge without stepped box silhouettes. */
  wedge(
    back: Point,
    front: Point,
    width: number,
    tip: number,
    height: number,
    endHeight: number,
  ): void {
    const corner = (end: boolean, side: number, top: number): Point =>
      add(end ? front : back, [
        side * (end ? tip : width) * 0.5,
        top * (end ? endHeight : height),
        0,
      ]);
    const d = delta(front, back);
    for (const end of [false, true])
      this.face(
        [0, 0, end ? 1 : -1],
        corner(end, -1, 0),
        corner(end, 1, 0),
        corner(end, 1, 1),
        corner(end, -1, 1),
      );
    for (const side of [-1, 1])
      this.face(
        [side * d[2], 0, -side * d[0] + (width - tip) * 0.5],
        corner(false, side, 0),
        corner(true, side, 0),
        corner(true, side, 1),
        corner(false, side, 1),
      );
    for (const top of [0, 1]) {
      const sign = top ? 1 : -1;
      this.face(
        [0, sign * d[2], -sign * (d[1] + top * (endHeight - height))],
        corner(false, -1, top),
        corner(false, 1, top),
        corner(true, 1, top),
        corner(true, -1, top),
      );
    }
  }
  /** Join two existing, equally sampled CCW rings. The radial derivative followed by the
   * axial derivative points outwards. The last quad closes directly onto the first vertex. */
  private stitch(a: number, b: number, sides: number): void {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      this.i.push(a + j, a + k, b + j, a + k, b + k, b + j);
    }
  }
  /** Flat caps split the side normals at the machined edge. Use an existing rim vertex as fan centre. */
  private cap(
    c: Point,
    u: Point,
    v: Point,
    r: number,
    out: Point,
    sides: number,
    reverse: boolean,
  ): void {
    const first = this.p.length / 3;
    for (let i = 0; i < sides; i++) this.vertex(add(c, radial(u, v, r, (turn * i) / sides)), out);
    for (let j = 1; j < sides - 1; j++) {
      if (reverse) this.i.push(first, first + j + 1, first + j);
      else this.i.push(first, first + j, first + j + 1);
    }
  }
  /** Capped frustum between two arbitrary points. The longitudinal slope contributes to
   * the side normal, so a tapered brass ferrule does not shade like a straight cylinder. */
  rod(a: Point, b: Point, ra: number, rb: number, sides: number): void {
    const d = delta(b, a),
      w = unit(d),
      [u, v] = basis(w);
    const slope = (ra - rb) / Math.hypot(...d);
    const first = this.p.length / 3;
    for (const end of [false, true])
      for (let i = 0; i < sides; i++) {
        const n = radial(u, v, 1, (turn * i) / sides);
        this.vertex(add(end ? b : a, mul(n, end ? rb : ra)), unit(add(n, mul(w, slope))));
      }
    this.stitch(first, first + sides, sides);
    this.cap(a, u, v, ra, mul(w, -1), sides, true);
    this.cap(b, u, v, rb, w, sides, false);
  }
  /** Closed shell stock but a genuinely open vessel passage. The four
   * rings are outside, inside, lower return and top lip: no full disk. */
  annularWall(
    lo: number,
    hi: number,
    a: number,
    b: number,
    thickness: number,
    sides: number,
    smooth = false,
  ): void {
    // Wall and inside return have the same taper but opposing gradients.
    // Split off the horizontal mouth, even with a polished transparent jug.
    const wall = (angle: number): Point =>
      unit([Math.cos(angle), (a - b) / (hi - lo), Math.sin(angle)]);
    for (let i = 0; i < sides; i++) {
      const t = (turn * i) / sides,
        u = (turn * (i + 1)) / sides;
      const normal: Point = [Math.cos((t + u) / 2), 0, Math.sin((t + u) / 2)];
      const p = (radius: number, y: number, angle: number): Point => [
        radius * Math.cos(angle),
        y,
        radius * Math.sin(angle),
      ];
      const n = smooth ? wall(t) : normal,
        m = smooth ? wall(u) : normal;
      this.face(
        normal,
        p(a, lo, t),
        p(a, lo, u),
        p(b, hi, u),
        p(b, hi, t),
        smooth ? [n, m, m, n] : undefined,
      );
      this.face(
        mul(normal, -1),
        p(a - thickness, lo, t),
        p(b - thickness, hi, t),
        p(b - thickness, hi, u),
        p(a - thickness, lo, u),
        smooth ? [mul(n, -1), mul(n, -1), mul(m, -1), mul(m, -1)] : undefined,
      );
      this.face(
        [0, 1, 0],
        p(b, hi, t),
        p(b, hi, u),
        p(b - thickness, hi, u),
        p(b - thickness, hi, t),
      );
      this.face(
        [0, -1, 0],
        p(a, lo, t),
        p(a - thickness, lo, t),
        p(a - thickness, lo, u),
        p(a, lo, u),
      );
    }
  }
  /** A square cabinet plate or circular sleeve drilled through along Z.
   * Sectors use a multiple of eight: every corner of a square outer profile
   * is sampled exactly. The inner loop stays a circle. Sharing chord rays
   * across plates, seals and drum avoids cracks without triangulating solid
   * booleans. Normals face the shaft on the inside and out on the casing. */
  frontBore(
    centre: Point,
    depth: number,
    inner: number,
    outer: number,
    sides: number,
    square: boolean,
    smooth = false,
  ) {
    const point = (index: number, front: number, rim: boolean): Point => {
      const a = (turn * (index % sides)) / sides;
      const x = Math.cos(a),
        y = Math.sin(a);
      const r = rim ? outer / (square ? Math.max(Math.abs(x), Math.abs(y)) : 1) : inner;
      return add(centre, [r * x, r * y, (front * depth) / 2]);
    };
    for (let i = 0; i < sides; i++) {
      const a = point(i, -1, false),
        b = point(i + 1, -1, false),
        c = point(i + 1, 1, false),
        d = point(i, 1, false);
      const e = point(i, -1, true),
        f = point(i + 1, -1, true),
        g = point(i + 1, 1, true),
        h = point(i, 1, true);
      this.face([0, 0, 1], d, h, g, c);
      this.face([0, 0, -1], a, b, f, e);
      // Split square plate faces at corners, but follow the radial
      // gradient on both cylindrical sleeves and the common inner bore.
      const n = smooth ? unit([a[0] - centre[0], a[1] - centre[1], 0]) : undefined;
      const m = smooth ? unit([b[0] - centre[0], b[1] - centre[1], 0]) : undefined;
      this.face(
        [f[1] - e[1], e[0] - f[0], 0],
        e,
        f,
        g,
        h,
        !square && n && m ? [n, m, m, n] : undefined,
      );
      this.face(
        [a[1] - b[1], b[0] - a[0], 0],
        a,
        d,
        c,
        b,
        n && m ? [mul(n, -1), mul(n, -1), mul(m, -1), mul(m, -1)] : undefined,
      );
    }
  }
  /** Ellipsoid with unique poles, not a collapsed end ring. The inverse radii give the
   * normalized gradient of x²/rx² + y²/ry² + z²/rz², including flattened mouse shells. */
  oval(c: Point, r: Point, sides: number): void {
    const rings = sides / 2 - 1;
    const pole = this.vertex(add(c, [0, -r[1], 0]), [0, -1, 0]);
    for (let j = 1; j <= rings; j++) {
      const lat = (Math.PI * j) / (rings + 1) - Math.PI / 2;
      const scale = Math.cos(lat);
      for (let i = 0; i < sides; i++) {
        const alpha = (turn * i) / sides;
        const x = scale * Math.cos(alpha),
          y = Math.sin(lat),
          z = -scale * Math.sin(alpha);
        this.vertex(add(c, [x * r[0], y * r[1], z * r[2]]), unit([x / r[0], y / r[1], z / r[2]]));
      }
      if (j > 1) this.stitch(pole + 1 + (j - 2) * sides, pole + 1 + (j - 1) * sides, sides);
    }
    const top = this.vertex(add(c, [0, r[1], 0]), [0, 1, 0]);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.i.push(pole, pole + 1 + j, pole + 1 + i, top, top - sides + i, top - sides + j);
    }
  }
  /** Sweep along a smooth centreline using tangent bisectors and parallel transport.
   * This preserves a cable cross-section around bends without one sphere and two caps
   * at every joint. Closed loops require no duplicate end vertices or hidden caps. */
  path(points: readonly Point[], radius: number, sides: number, closed: boolean): void {
    let last: Point | undefined;
    const start = this.p.length / 3;
    const caps: (() => void)[] = [];
    const count = points.length;
    for (const [i, p] of points.entries()) {
      const prev = points[i - 1] ?? (closed ? points[count - 1] : p) ?? p;
      const next = points[i + 1] ?? (closed ? points[0] : p) ?? p;
      const tangent = unit(delta(next, prev));
      const [u, v] = basis(tangent, last);
      last = v;
      for (let j = 0; j < sides; j++) {
        const n = radial(u, v, 1, (turn * j) / sides);
        this.vertex(add(p, mul(n, radius)), n);
      }
      if (i > 0) this.stitch(start + (i - 1) * sides, start + i * sides, sides);
      if (!closed && (i === 0 || i === count - 1))
        caps.push(() => {
          this.cap(p, u, v, radius, i === 0 ? mul(tangent, -1) : tangent, sides, i === 0);
        });
    }
    for (const cap of caps) cap();
    if (closed) this.stitch(start + (count - 1) * sides, start, sides);
  }
}
/** In-plane displacement around an orthonormal basis. */
function radial(u: Point, v: Point, r: number, a: number): Point {
  return add(mul(u, r * Math.cos(a)), mul(v, r * Math.sin(a)));
}
