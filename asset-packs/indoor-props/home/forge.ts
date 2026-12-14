import { HomewareOperations } from "./interactions";
import { tooling } from "../detailing";
import type { GalleryGeometryQuality, GalleryMesh, GeometryBatch } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { finish, type Finish, type SurfaceSettings } from "./materials";

/** Millimetres, Y up. Dimensions stay in familiar craft units until the single
 * Float32 conversion into the SDK's metre frame. The side of a pourer is +X. */
export type P = readonly [number, number, number];
export type Profile = readonly (readonly [radius: number, height: number])[];
export type Level = 0 | 1 | 2;
export const tau = Math.PI * 2;
export const pair = [-1, 1] as const;
export const origin: P = [0, 0, 0];
export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const subtract = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: P, s: number): P => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P): P => times(a, 1 / (Math.hypot(...a) || 1));
export const at = <T>(list: readonly T[], index: number): T => {
  const value = list[index];
  if (value === undefined) throw Error("Incomplete homeware shape at " + String(index));
  return value;
};
export const samples = <T>(n: number, fn: (t: number, i: number) => T): T[] =>
  Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export const around = (n: number, fn: (angle: number, i: number) => void) => {
  for (let i = 0; i < n; i++) fn((i * tau) / n, i);
};
export const orbit = (r: number, h: number, a: number): P => [Math.cos(a) * r, h, Math.sin(a) * r];
export const local = (id: string) => parseLocalId(id, "/homewares");

/** A finish is a draw, NOT a semantic region. Two silver tines can share a PBR
 * batch and still have distinct durable slot keys with exact triangle ranges. */
class Batch {
  lift = 0;
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly indices: number[] = [];
  readonly surfaces: {
    slot: ReturnType<typeof local>;
    part: string;
    firstIndex: number;
    indexCount: number;
  }[] = [];
  constructor(
    readonly material: Finish,
    readonly scale: P,
  ) {}
  point(p: P) {
    const index = this.positions.length / 3;
    this.positions.push(
      Math.fround(p[0] * this.scale[0]),
      Math.fround((p[1] + this.lift) * this.scale[1]),
      Math.fround(p[2] * this.scale[2]),
    );
    this.normals.push(0, 0, 0);
    return index;
  }
  vertex(index: number): P {
    const i = index * 3;
    return [at(this.positions, i), at(this.positions, i + 1), at(this.positions, i + 2)];
  }
  face(i: number, j: number, k: number) {
    const p = this.vertex(i);
    const n = cross(subtract(this.vertex(j), p), subtract(this.vertex(k), p));
    // A turned pole has one collapsed half-cell. Test actual float coordinates,
    // not a unit-specific epsilon that would throw away small wire triangles.
    if (!n[0] && !n[1] && !n[2]) return;
    this.indices.push(i, j, k);
    for (const a of [i * 3, j * 3, k * 3]) {
      for (const c of [0, 1, 2] as const) this.normals[a + c] = at(this.normals, a + c) + n[c];
    }
  }
  /** Faces are separated at hard corners. If a very narrow return or an extreme
   * user edit overwhelms smoothing, isolate just the affected face, not the coil. */
  end() {
    for (let i = 0; i < this.normals.length; i += 3) {
      const len = Math.hypot(at(this.normals, i), at(this.normals, i + 1), at(this.normals, i + 2));
      if (!len) this.normals[i + 1] = 1;
      else for (let j = i; j < i + 3; j++) this.normals[j] = at(this.normals, j) / len;
    }
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = at(this.indices, i),
        b = at(this.indices, i + 1),
        c = at(this.indices, i + 2);
      const p = this.vertex(a);
      const n = cross(subtract(this.vertex(b), p), subtract(this.vertex(c), p));
      const dir = (id: number) =>
        dot(n, [
          at(this.normals, 3 * id),
          at(this.normals, 3 * id + 1),
          at(this.normals, 3 * id + 2),
        ]);
      if (dir(a) + dir(b) + dir(c) <= 0) {
        const face = unit(n);
        for (let j = i; j < i + 3; j++) {
          const point = this.vertex(at(this.indices, j));
          this.indices[j] = this.positions.length / 3;
          this.positions.push(...point);
          this.normals.push(...face);
        }
      }
    }
    const geometry = {
      id: local("draw." + this.material),
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      indices:
        this.positions.length / 3 > 65535
          ? new Uint32Array(this.indices)
          : new Uint16Array(this.indices),
      mapping: { kind: "triplanar", metresPerUnit: 0.08 },
      surfaces: this.surfaces,
    } as const satisfies GeometryBatch;
    return geometry;
  }
}

const triangleLimit = 24000;
type Thickness = number | ((t: number) => number);
export class Forge {
  /** Vertical datum for items placed on their own stand or dock. */
  lift = 0;
  private readonly groups = new Map<Finish, Batch>();
  readonly live?: HomewareOperations;
  /** Exact owners emitted at the requested tier so optional strips or
   * clasps never point to a missing LOD. A fixed neighbour is not implied. */
  owners(): string[] {
    return [...this.groups.values()].flatMap((b) => b.surfaces.map((s) => s.part));
  }
  readonly sides: number;
  readonly wire: number;
  readonly steps: number;
  constructor(
    readonly level: Level,
    private readonly values: SurfaceSettings,
    live = false,
    private readonly quality: GalleryGeometryQuality = "standard",
  ) {
    if (live) this.live = new HomewareOperations(values);
    // Cardinal directions are present at every level; contact points remain fixed.
    const tool = tooling[quality];
    this.sides = ([tool.turn, 16, 8] as const)[level];
    this.wire = ([tool.wire, 8, 4] as const)[level];
    this.steps = ([tool.steps, 8, 4] as const)[level];
  }
  /** Check before computing packed normals or allocating typed buffers. */
  fitsBudget(): boolean {
    let indices = 0;
    for (const group of this.groups.values()) indices += group.indices.length;
    return indices <= 3 * triangleLimit;
  }
  private part(name: string, material: Finish, emit: (b: Batch) => void) {
    const k = this.values.scale / 100000;
    const b =
      this.groups.get(material) ?? new Batch(material, [k, k, (k * this.values.depth) / 100]);
    this.groups.set(material, b);
    b.lift = this.lift;
    const from = b.indices.length;
    emit(b);
    const count = b.indices.length - from;
    if (!count) throw Error("Empty generated surface: " + name);
    const part = local(name);
    b.surfaces.push({ part, slot: part, firstIndex: from, indexCount: count });
  }
  /** U rows follow a profile. V wraps around it. Cross(dU,dV) points out.
   * No duplicate seam; coincident poles contribute exactly one fan triangle. */
  private grid(
    b: Batch,
    rows: number,
    columns: number,
    fn: (i: number, j: number) => P,
    wrap = true,
    loop = false,
  ) {
    const start = b.positions.length / 3;
    const width = columns + (wrap ? 0 : 1);
    for (let i = 0; i < rows + (loop ? 0 : 1); i++)
      for (let j = 0; j < width; j++) b.point(fn(i, j));
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < columns; j++) {
        const a = start + i * width + j,
          c = start + i * width + ((j + 1) % width);
        const stride = loop && i === rows - 1 ? (1 - rows) * width : width;
        b.face(a, a + stride, c);
        b.face(c, a + stride, c + stride);
      }
  }
  /** Craft a surface of revolution. Continue down the inside of a lip to leave
   * an actual cavity instead of painting a dark disc at the mouth. */
  turn(name: string, m: Finish, profile: Profile, pos: P = origin, oval = 1, sides = this.sides) {
    this.part(name, m, (b) => {
      const row = (i: number, j: number): P => {
        const [r, y] = at(profile, i);
        const a = (tau * j) / sides;
        return add(pos, [r * Math.cos(a), y, r * oval * Math.sin(a)]);
      };
      let first = 0;
      for (let i = 1; i < profile.length; i++) {
        if (i !== profile.length - 1) {
          const a = at(profile, i - 1),
            c = at(profile, i),
            d = at(profile, i + 1);
          const u = unit([c[0] - a[0], c[1] - a[1], 0]),
            v = unit([d[0] - c[0], d[1] - c[1], 0]);
          if (dot(u, v) > 0.52) continue;
        }
        const begin = first;
        this.grid(b, i - first, sides, (s, j) => row(s + begin, j));
        first = i;
      }
    });
  }
  cyl(
    name: string,
    m: Finish,
    r: number,
    y0: number,
    y1: number,
    pos: P = origin,
    rTop = r,
    oval = 1,
    sides = this.sides,
  ) {
    this.turn(
      name,
      m,
      [
        [0, y0],
        [r, y0],
        [rTop, y1],
        [0, y1],
      ],
      pos,
      oval,
      sides,
    );
  }
  orb(name: string, m: Finish, pos: P, radii: P, coarse = false) {
    const n = coarse ? this.wire : this.sides;
    this.turn(
      name,
      m,
      samples(n / 2, (t): [number, number] => [
        t === 0 || t === 1 ? 0 : radii[0] * Math.sin(Math.PI * t),
        -radii[1] * Math.cos(Math.PI * t),
      ]),
      pos,
      radii[2] / radii[0],
      n,
    );
  }
  /** Round a cord, bail, stalk or conduit along any 3D path. Project the last
   * normal onto the next section rather than restarting a frame at every bend:
   * whisk loops and sprayer necks would otherwise kink at a vertical tangent. */
  tube(
    name: string,
    m: Finish,
    path: readonly P[],
    radius: Thickness,
    sides = this.wire,
    caps = true,
  ) {
    const last = path.length - 1;
    if (last < 1) throw Error("Missing path");
    this.part(name, m, (b) => {
      let normal: P = [0, 0, 1];
      const frames = path.map((pt, i) => {
        const tangent = unit(
          subtract(at(path, Math.min(i + 1, last)), at(path, Math.max(0, i - 1))),
        );
        if (Math.abs(dot(normal, tangent)) > 0.999)
          normal = Math.abs(tangent[0]) > 0.95 ? [0, 1, 0] : [1, 0, 0];
        normal = unit(subtract(normal, times(tangent, dot(normal, tangent))));
        return {
          pt,
          u: normal,
          v: cross(normal, tangent),
          size: typeof radius === "number" ? radius : radius(i / last),
        };
      });
      const point = (i: number, j: number): P => {
        const { pt, u, v, size } = at(frames, i);
        const a = (j * tau) / sides;
        return add(pt, add(times(u, size * Math.cos(a)), times(v, size * Math.sin(a))));
      };
      this.grid(b, last, sides, point);
      if (caps)
        for (const top of [false, true]) {
          const end = top ? last : 0;
          this.grid(b, 1, sides, (i, j) =>
            (top ? i === 1 : i === 0) ? at(path, end) : point(end, j),
          );
        }
    });
  }
  rod(name: string, m: Finish, a: P, b: P, r: number, top = r, sides = this.wire) {
    this.tube(name, m, [a, b], (t) => r + (top - r) * t, sides);
  }
  /** Translate each profile ring horizontally with its own centre. Unlike
   * an axis-normal rod, its bearing cap remains exactly in the Y datum
   * even when the decorative shaft leans steeply. */
  seatedRod(name: string, m: Finish, a: P, b: P, sole: number, top: number) {
    if (!(a[1] < b[1] && sole > 0 && top > 0)) throw RangeError("Invalid seated rod");
    const profile = [
      [a, 0],
      [a, sole],
      [b, top],
      [b, 0],
    ] as const;
    this.part(name, m, (batch) => {
      this.grid(batch, 3, this.wire, (i, j) => {
        const [p, r] = at(profile, i);
        const angle = (tau * j) / this.wire;
        return add(p, [r * Math.cos(angle), 0, r * Math.sin(angle)]);
      });
    });
  }
  ring(
    name: string,
    m: Finish,
    r: number,
    y: number,
    thickness: number,
    pos: P = origin,
    oval = 1,
  ) {
    const n = this.sides;
    // A thin wire needs radial samples around the whole vessel, not the
    // same local cross-section as a heavy rolled handle.
    const roll = Math.min(tooling[this.quality].lip, thickness < 4 ? 8 : 12);
    if (this.quality === "high" || this.quality === "ultra") {
      // A rolled rim is a closed tube, not a path with two loose end frames.
      // The ellipse gradient keeps the gauge constant at the narrow ends.
      // Both seams share indices, so there is no open notch or highlight seam.
      this.part(name, m, (b) => {
        this.grid(
          b,
          roll,
          n,
          (i, j) => {
            const a = (tau * j) / n,
              t = (tau * i) / roll;
            const x = Math.cos(a),
              z = Math.sin(a);
            const k = (thickness * Math.cos(t)) / Math.hypot(oval * x, z);
            return add(pos, [(r + oval * k) * x, y + thickness * Math.sin(t), (r * oval + k) * z]);
          },
          true,
          true,
        );
      });
      return;
    }
    this.tube(
      name,
      m,
      samples(n, (t) => add(pos, [r * Math.cos(t * tau), y, oval * r * Math.sin(t * tau)])),
      thickness,
      ([roll, 6, 4] as const)[this.level],
      false,
    );
  }
  /** Extrude a plank with real corner fillets. The independent upper/lower
   * caps keep highlight normals on the face and bevel from averaging. */
  panel(name: string, m: Finish, pos: P, size: P, radius = 0, yaw = 0) {
    const [w, h, d] = times(size, 0.5);
    const r = Math.min(radius, w * 0.99, d * 0.99);
    const plan: P[] = [];
    const n = ([tooling[this.quality].corner, 2, 1] as const)[this.level];
    for (let corner = 0; corner < 4; corner++) {
      const sx = corner === 0 || corner === 3 ? 1 : -1,
        sz = corner < 2 ? 1 : -1;
      for (let i = 0; i <= (r ? n : 0); i++) {
        const a = ((corner + i / n) * Math.PI) / 2;
        const x = (w - r) * sx + r * Math.cos(a),
          z = (d - r) * sz + r * Math.sin(a);
        plan.push([
          x * Math.cos(yaw) - z * Math.sin(yaw),
          0,
          x * Math.sin(yaw) + z * Math.cos(yaw),
        ]);
      }
    }
    this.part(name, m, (b) => {
      const point = (j: number, top: boolean): P =>
        add(add(pos, [0, top ? h : -h, 0]), at(plan, j % plan.length));
      if (r) this.grid(b, 1, plan.length, (i, j) => point(j, i === 1));
      else for (let j = 0; j < 4; j++) this.grid(b, 1, 1, (i, k) => point(j + k, i === 1), false);
      for (const top of [false, true])
        this.grid(b, 1, plan.length, (i, j) =>
          (top ? i === 1 : i === 0) ? add(pos, [0, top ? h : -h, 0]) : point(j, top),
        );
    });
  }
  /** Paired surfaces make thin folded cloth and sheet metal readable from both
   * sides without relying on a renderer-specific culling switch. */
  sheet(
    name: string,
    m: Finish,
    rows: number,
    cols: number,
    fn: (u: number, v: number) => P,
    back = true,
  ) {
    this.part(name, m, (b) => {
      this.grid(b, rows, cols, (i, j) => fn(i / rows, j / cols), false);
      if (back) this.grid(b, rows, cols, (i, j) => fn(i / rows, 1 - j / cols), false);
    });
  }
  output() {
    const meshes: GalleryMesh[] = [];
    const geometry: GeometryBatch[] = [];
    for (const [kind, b] of this.groups) {
      const g = b.end();
      geometry.push(g);
      meshes.push({
        ...g,
        ...finish(kind, this.values, !!this.live),
        part: at(g.surfaces, 0).part,
      });
    }
    const facts = {
      Triangles: geometry.reduce((n, b) => n + b.indices.length / 3, 0),
      Draws: meshes.length,
      LOD: this.level,
      Regions: geometry.reduce((n, b) => n + b.surfaces.length, 0),
    };
    if (facts.Triangles > triangleLimit) throw Error("Homeware exceeds triangle budget");
    return { geometry, model: { meshes, facts } };
  }
}
