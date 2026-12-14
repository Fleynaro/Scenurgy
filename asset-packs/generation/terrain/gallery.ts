import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import type { Bounds, ContextAt, Instance, XYZ } from "../contracts";
import type { Portal } from "./caves";
import type { Rim } from "./skirt";
import { type LandSurface, fade, noise } from "./fields";
import { aggregate } from "./aggregate";
import { pigment, soilSample, soilUV } from "./surface";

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
  private readonly uv: number[] = [];
  private readonly surfaces: (SurfaceRange & { part: string })[] = [];
  private readonly weld = new Map<Vertex, number>();
  constructor(
    private readonly bounds: Bounds,
    private readonly cave: Portal,
    private readonly stock: "rock" | "soil",
  ) {}
  private vertex(p: Vertex, part: string) {
    const old = this.weld.get(p);
    if (old !== undefined) return old;
    const id = this.positions.length / 3;
    this.weld.set(p, id);
    this.positions.push(p.x - this.bounds.min.x, p.y, p.z - this.bounds.min.z);
    const length = Math.hypot(p.nx, p.ny, p.nz) || 1;
    this.normals.push(p.nx / length, p.ny / length, p.nz / length);
    this.colors.push(p.r, p.g, p.b, 1);
    if (this.stock === "soil") {
      soilUV(this.uv, this.bounds.min, p);
      return id;
    }
    // Unwrap the vault around the dry floor axis and project the cut
    // faces frontally. A non-periodic warp in the native frame dephases
    // mineral seams along the floor and preserves signed page continuity.
    const { x, z } = this.cave.local(p),
      h = p.y - this.cave.y;
    const seed = this.cave.seed;
    const u = 0.24 * noise(seed ^ 41, x + z * 0.88, h - z * 0.41, 3.85);
    const v = 0.23 * noise(seed ^ 74, z - x * 0.84, h + x * 0.56, 2.95);
    if (part === "vault") {
      const floor = -4.7 - ((z - 16) * 1.1) / 24;
      this.uv.push(z / 3.7 + u, Math.atan2(x, h - floor) * 1.12 + v);
    } else if (part === "arch" || part === "endwall") {
      this.uv.push((x + 0.21 * h) / 4.2 + u, (h - 0.16 * x) / 3.9 + v);
    } else this.uv.push(x / 3.7 + u, (z - 0.23 * h) / 3.7 + v);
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
        this.indices.push(this.vertex(start, part), this.vertex(p, part), this.vertex(q, part));
      }
    });
    const indexCount = this.indices.length - firstIndex;
    if (indexCount) this.surfaces.push({ firstIndex, indexCount, slot, part });
  }
  finish(): GalleryMesh | undefined {
    if (!this.indices.length) return;
    return {
      part: this.stock === "rock" ? "cave" : "bank",
      material: this.stock === "rock" ? "cut-stone" : "soil",
      surfaceMap: aggregate(this.stock, this.uv),
      color: [1, 1, 1],
      roughness: this.stock === "rock" ? 0.93 : 0.94,
      positions: new Float32Array(this.positions),
      indices: new Uint16Array(this.indices),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      surfaces: this.surfaces,
    };
  }
}

/** Resolve the common stitched top into native and terrain pigments.
 * Preserve sharp breaks at the arch and share tilted normals across the
 * eroded ridge without blending the upper rock into the buried roof. */
function join(
  cave: Portal,
  field: LandSurface,
  vertices: readonly Vertex[],
  emit: Triangle,
  contextAt?: ContextAt,
) {
  const cache = new Map<Rim, Vertex>();
  function resolve(n: Rim): Vertex {
    const previous = cache.get(n);
    if (previous) return previous;
    const p = n.index === undefined ? undefined : vertices[n.index];
    const v = p
      ? { ...n, r: p.r, g: p.g, b: p.b }
      : { ...n, ...soilSample(field, field.knot(n.x, n.z), contextAt) };
    cache.set(n, v);
    return v;
  }
  for (const [a, b, c] of cave.skirt(field)) emit(resolve(a), resolve(b), resolve(c));
}

/** Adapter around a pure stock-building leaf. Its closed gallery is held
 * invariant across visual tiers for geometric continuity at mixed-LOD cuts.
 * The open approach replaces land; beyond the arch the terrain remains. */
export function excavate(
  cave: Portal,
  field: LandSurface,
  bounds: Bounds,
  contextAt?: ContextAt,
): Instance | undefined {
  const native = cave.geometry();
  const bank = new PageStone(bounds, cave, "soil");
  const rock = new PageStone(bounds, cave, "rock");
  const { positions: v, normals: n, colors: k, indices: ix } = native;
  const dx = Math.sin(cave.yaw),
    dz = Math.cos(cave.yaw);
  const vertices = Array.from({ length: v.length / 3 }, (_, i): Vertex => {
    const u = Number(v[3 * i]),
      h = Number(v[3 * i + 1]),
      station = Number(v[3 * i + 2]);
    const tx = Number(n[3 * i]),
      tz = Number(n[3 * i + 2]);
    const site = cave.world(u, station);
    // Pigment follows irregular strata in rock, not the elevation of a
    // hidden rectangular pad. Over soil shoulders, fade to the local
    // terrain colour before the native mouth reaches its angular zipper.
    const variation = noise(cave.seed ^ 27, u - station * 0.21, h * 2.1 + station * 0.84, 3.4);
    const tint = 1 + 0.28 * variation;
    const cover =
      Math.max(fade(station, 7), fade(8 - Math.abs(u), 4) * fade(station - 9, 7)) *
      (0.82 + 0.14 * variation);
    const rgb =
      cover > 0
        ? pigment(
            field.landscape.seed,
            { ...site, ...field.landscape.survey(site), y: cave.y + h },
            Math.max(0, -h * 0.2),
            contextAt,
          )
        : undefined;
    const component = (channel: number) =>
      Number(k[i * 4 + channel]) * tint * (1 - cover) + (rgb?.[channel] ?? 0) * cover;
    const p = {
      ...site,
      y: cave.y + h,
      nx: tx * dz + tz * dx,
      ny: Number(n[3 * i + 1]),
      nz: tz * dz - tx * dx,
      r: component(0),
      g: component(1),
      b: component(2),
    };
    return p;
  });
  const approach = native.surfaces[0];
  if (!approach) throw Error("Missing native approach");
  bank.section("collar", approach.slot, (emit) => {
    join(cave, field, vertices, emit, contextAt);
  });
  for (const range of native.surfaces) {
    const page = range === approach ? bank : rock;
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
  const meshes = [rock.finish(), bank.finish()].filter((mesh): mesh is GalleryMesh => !!mesh);
  if (!meshes.length) return;
  return {
    id: JSON.stringify(["cave", cave.source.id, bounds.min.x, bounds.min.z]),
    source: cave.source.id,
    classId: "cave",
    providerId: "nature:graded-gallery",
    at: { ...bounds.min, y: 0 },
    yaw: 0,
    params: { ...cave.at, y: cave.y, yaw: cave.yaw, width: 16, depth: 40 },
    meshes,
  };
}
