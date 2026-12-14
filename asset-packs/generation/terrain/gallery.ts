import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import type { Bounds, Instance, XYZ } from "../contracts";
import type { Portal } from "./caves";
import { PITCH, type LandSurface } from "./fields";
import { pigment } from "./surface";

/** Retain high-precision world positions until after clipping. Rounding a
 * million-metre translation before subtracting the page origin would move
 * the collar by several centimetres relative to the rest of the aperture. */
interface Vertex extends XYZ {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}
type Part = SurfaceRange["slot"];
type Triangle = (a: Vertex, b: Vertex, c: Vertex) => void;

/** The lower coordinate is always the first endpoint, even when clipped in
 * reverse by the adjacent face. This is important for shared page edges. */
function split(a: Vertex, b: Vertex, axis: "x" | "z", plane: number): Vertex {
  if (a[axis] > b[axis]) return split(b, a, axis, plane);
  const f = (plane - a[axis]) / (b[axis] - a[axis]);
  const lerp = (c: keyof Vertex) => a[c] + (b[c] - a[c]) * f;
  return {
    x: axis === "x" ? plane : lerp("x"),
    z: axis === "z" ? plane : lerp("z"),
    y: lerp("y"),
    nx: lerp("nx"),
    ny: lerp("ny"),
    nz: lerp("nz"),
    r: lerp("r"),
    g: lerp("g"),
    b: lerp("b"),
  };
}

function halfSpace(
  poly: readonly Vertex[],
  axis: "x" | "z",
  cut: number,
  above: boolean,
): readonly Vertex[] {
  let a = poly.at(-1);
  if (!a) return [];
  const out: Vertex[] = [];
  for (const b of poly) {
    if ((a[axis] < cut && b[axis] > cut) || (a[axis] > cut && b[axis] < cut))
      out.push(split(a, b, axis, cut));
    if (above ? b[axis] >= cut : b[axis] <= cut) out.push(b);
    a = b;
  }
  return out;
}

/** A face exactly coplanar with a border belongs only to its positive side.
 * Clipped fragments of crossing faces instead share a single zero-area edge. */
class PageStone {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: (SurfaceRange & { part: string })[] = [];
  private readonly weld = new Map<Vertex, number>();
  constructor(private readonly bounds: Bounds) {}
  private vertex(p: Vertex) {
    const old = this.weld.get(p);
    if (old !== undefined) return old;
    const id = this.positions.length / 3;
    this.weld.set(p, id);
    this.positions.push(p.x - this.bounds.min.x, p.y, p.z - this.bounds.min.z);
    const length = Math.hypot(p.nx, p.ny, p.nz) || 1;
    this.normals.push(p.nx / length, p.ny / length, p.nz / length);
    this.colors.push(p.r, p.g, p.b, 1);
    return id;
  }
  section(part: string, slot: Part, draw: (emit: Triangle) => void) {
    const firstIndex = this.indices.length;
    draw((a, b, c) => {
      let poly: readonly Vertex[] = [a, b, c];
      for (const axis of ["x", "z"] as const) {
        const lo = this.bounds.min[axis],
          hi = this.bounds.max[axis];
        if (poly.every((p) => p[axis] >= hi) || poly.every((p) => p[axis] < lo)) return;
        if (poly.some((p) => p[axis] < lo)) poly = halfSpace(poly, axis, lo, true);
        if (poly.some((p) => p[axis] > hi)) poly = halfSpace(poly, axis, hi, false);
        if (poly.length < 3) return;
      }
      const start = poly[0];
      if (!start) return;
      for (let i = 2; i < poly.length; i++) {
        const p = poly[i - 1],
          q = poly[i];
        if (!p || !q) continue;
        const ux = p.x - start.x,
          uy = p.y - start.y,
          uz = p.z - start.z;
        const vx = q.x - start.x,
          vy = q.y - start.y,
          vz = q.z - start.z;
        if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-11) continue;
        this.indices.push(this.vertex(start), this.vertex(p), this.vertex(q));
      }
    });
    const indexCount = this.indices.length - firstIndex;
    if (indexCount) this.surfaces.push({ firstIndex, indexCount, slot, part });
  }
  finish(): GalleryMesh | undefined {
    if (!this.indices.length) return;
    return {
      part: "cave",
      material: "cut-stone",
      color: [1, 1, 1],
      roughness: 0.93,
      positions: new Float32Array(this.positions),
      indices: new Uint16Array(this.indices),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      surfaces: this.surfaces,
    };
  }
}

/** Join the original four-metre lattice to the actual native boundary.
 * Sorting the two convex rings around the same interior point and advancing
 * one edge at a time consumes every edge exactly once. Native approach knots
 * need not be uniform and no new T-junctions appear at the four corners. */
function join(cave: Portal, field: LandSurface, inner: readonly Vertex[], emit: Triangle) {
  const { min, max } = cave.collar;
  const outer: Vertex[] = [];
  const push = (x: number, z: number) => {
    const knot = field.knot(x, z);
    const rgb = pigment(field.landscape.seed, knot, 0);
    outer.push({
      x,
      y: knot.y,
      z,
      nx: 0,
      ny: 1,
      nz: 0,
      r: Number(rgb[0]),
      g: Number(rgb[1]),
      b: Number(rgb[2]),
    });
  };
  for (let x = min.x; x <= max.x; x += PITCH) {
    push(x, min.z);
    push(x, max.z);
  }
  for (let z = min.z + PITCH; z < max.z; z += PITCH) {
    push(min.x, z);
    push(max.x, z);
  }
  const angle = (v: Vertex) => Math.atan2(v.x - cave.centre.x, v.z - cave.centre.z);
  const ring = [
    ...inner.map((p) => ({ p, inside: true })),
    ...outer.map((p) => ({ p, inside: false })),
  ].sort((a, b) => angle(a.p) - angle(b.p));
  let i: Vertex | undefined, o: Vertex | undefined;
  for (const v of ring) {
    if (v.inside) i = v.p;
    else o = v.p;
  }
  if (!i || !o) throw Error("Empty aperture boundary");
  for (const v of ring) {
    const p = v.p;
    if ((o.z - i.z) * (p.x - i.x) - (o.x - i.x) * (p.z - i.z) <= 0)
      throw Error("Inverted aperture collar");
    emit(i, o, p);
    if (v.inside) i = p;
    else o = p;
  }
}

/** Adapter around a pure stock-building leaf. Its closed gallery is held
 * invariant across visual tiers for geometric continuity at mixed-LOD cuts.
 * The open approach replaces land; beyond the arch the terrain remains. */
export function excavate(cave: Portal, field: LandSurface, bounds: Bounds): Instance | undefined {
  const native = cave.geometry();
  const page = new PageStone(bounds);
  const { positions: v, normals: n, colors: k, indices: ix } = native;
  const rim = new Map<string, Vertex>();
  const dx = Math.sin(cave.yaw),
    dz = Math.cos(cave.yaw);
  const vertices = Array.from({ length: v.length / 3 }, (_, i): Vertex => {
    const u = Number(v[3 * i]),
      h = Number(v[3 * i + 1]),
      station = Number(v[3 * i + 2]);
    const tx = Number(n[3 * i]),
      tz = Number(n[3 * i + 2]);
    const p = {
      ...cave.world(u, station),
      y: cave.y + h,
      nx: tx * dz + tz * dx,
      ny: Number(n[3 * i + 1]),
      nz: tz * dz - tx * dx,
      r: Number(k[i * 4]),
      g: Number(k[i * 4 + 1]),
      b: Number(k[i * 4 + 2]),
    };
    if (h === 0 && station <= 16 && (Math.abs(u) === 8 || station === 0 || station === 16)) {
      rim.set(String(u) + "/" + String(station), { ...p, nx: 0, ny: 1, nz: 0 });
    }
    return p;
  });
  const approach = native.surfaces[0];
  if (!approach) throw Error("Missing native approach");
  page.section("collar", approach.slot, (emit) => {
    join(cave, field, [...rim.values()], emit);
  });
  for (const range of native.surfaces) {
    page.section(range.slot, range.slot, (emit) => {
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = vertices[Number(ix[i])],
          b = vertices[Number(ix[i + 1])],
          c = vertices[Number(ix[i + 2])];
        if (!a || !b || !c) throw Error("Missing native stone vertex");
        emit(a, b, c);
      }
    });
  }
  const mesh = page.finish();
  if (!mesh) return;
  return {
    id: JSON.stringify(["cave", cave.source.id, bounds.min.x, bounds.min.z]),
    source: cave.source.id,
    classId: "cave",
    providerId: "nature:graded-gallery",
    at: { ...bounds.min, y: 0 },
    yaw: 0,
    params: { ...cave.at, y: cave.y, yaw: cave.yaw, width: 16, depth: 40 },
    meshes: [mesh],
  };
}
