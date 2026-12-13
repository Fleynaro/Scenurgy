import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec2, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { key, local, need, stocks, type Paint, type Role } from "./identity";
import type { EscapePlan } from "./plan";
import type { EscapeDetail, EscapeControls } from "./controls";

/** Working basis (across, up, range). This drawing frame is reflected
 * relative to ship XYZ. The normal hint is transformed *before* the facet
 * writer chooses winding, so port, starboard and angled joins all agree. */
export const across: Vec3 = [1, 0, 0],
  up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0],
  along: Vec3 = [0, 0, 1];
export const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [
  a[0] + s * b[0],
  a[1] + s * b[1],
  a[2] + s * b[2],
];
const sub = (a: Vec3, b: Vec3) => add(a, b, -1);
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** @param c - Independently editable pigments. @returns Each paint's PBR
 * response. Only real diffusers and indicators receive emissive gain. */
function palette(c: EscapeControls) {
  const tint = (rgb: number, light: number, metallic: number, emission = 0) => {
    const v = (i: number) => Math.min(1, (((rgb >> i) & 255) * light) / 255);
    return {
      color: [v(16), v(8), v(0)] as const,
      metallic: emission ? metallic : metallic * (1 + 0.4 * c.wash),
      roughness: emission ? 0.25 : c.roughness,
      emission: emission * c.gain,
      weathering: emission ? 0 : 0.45 * c.wear,
    };
  };
  return {
    frame: tint(c.frame, 1.04, 0.36),
    wall: tint(c.wall, 1, 0.31),
    iron: tint(c.frame, 0.66, 0.4),
    ink: tint(c.frame, 0.28, 0.27),
    steel: tint(c.steel, 1, 0.53),
    floor: tint(c.floor, 1.25, 0.35),
    stripe: tint(c.guide, 1, 0.18),
    tread: tint(c.frame, 1.35, 0.43),
    ice: tint(c.lamp, 1, 0.04, 1.06),
    amber: tint(c.indicator, 1, 0.03, 1.2),
    green: tint(c.signal, 1, 0.02, 1.39),
  } satisfies Record<Paint, unknown>;
}

/** A tiny shared scuff map. A continuous hash of texel indices avoids
 * global randomness. Its coordinates describe machining, not illumination. */
function grain(lod: EscapeDetail, wear: number) {
  const n = lod === 0 ? 128 : 64,
    rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + y * n,
        hash = Math.imul(i ^ (i << 8), 0x27d4eb2d) >>> 0;
      // Flecks and rolling marks come from the stock, not plank edge distance.
      const scoring = Math.imul(y ^ (y << 9), 0x85ebca6b) >>> 0;
      const value = Math.round(255 - wear * (15 + (56 * hash + 27 * scoring) / 4294967296));
      rgba.set([value, value, value, 255], i * 4);
    }
  // Surfaces of an occurrence share UV extents. Position/normal buffers
  // may be arbitrarily transformed, so recover the drawn local plane first.
  return { width: n, height: n, rgba };
}

/** One metrology and material stream per room. The first traversal admits
 * the part tree, attachment datums and LOD-invariant contact list. The
 * second writes directly into the SDK's exactly-sized typed buffers. */
export class Stock extends Facets<EscapePlan, Paint> {
  readonly parts: AssetPart[] = [{ id: local("escape"), type: key("part.tunnel"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  private readonly datums = new Map<string, Vec3>([["escape", [0, 0, 0]]]);
  private readonly owners = new Map<string, string>();
  private counting = true;
  constructor(
    readonly p: EscapePlan,
    readonly lod: EscapeDetail,
  ) {
    super("escape", p, lod, 1);
  }
  /** @param id - Stable path. @param role - Physical kind. @param at -
   * Absolute datum, decomposed only once into the closest actual parent. */
  partAt(id: string, role: Role, at: Vec3) {
    if (!this.counting || this.datums.has(id)) return;
    let parent = id;
    do {
      parent = parent.slice(0, parent.lastIndexOf("."));
    } while (!this.datums.has(parent) && parent.includes("."));
    if (!this.datums.has(parent)) parent = "escape";
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { position: sub(at, need(this.datums.get(parent))), rotation: fixed.rotation },
    });
    this.datums.set(id, at);
  }
  /** @param out - Local visible half-space. @param solid - Append to real
   * contact geometry; thin printed graphics never become walking obstacles.
   * The two contact triangles use the same diagonal as the optical face. */
  patch(
    id: string,
    role: Role,
    coat: Paint,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    const A = this.p.point(a),
      B = this.p.point(b),
      C = this.p.point(c),
      D = d ? this.p.point(d) : undefined,
      N = this.p.vector(out);
    if (this.counting) {
      this.partAt(id, role, add(A, sub(C, A), 0.5));
      const slot = id + "." + coat;
      if (!this.owners.has(slot)) {
        this.owners.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + coat),
          substance: parseSymbol("star-wars:" + stocks[coat], ""),
          optical: { kind: "opaque" },
        });
      }
      if (solid) {
        const flip = dot(cross(sub(B, D ?? A), sub(C, A)), N) < 0;
        this.contact.push(...A, ...(flip ? C : B), ...(flip ? B : C));
        if (D) this.contact.push(...A, ...(flip ? D : C), ...(flip ? C : D));
      }
    }
    this.owner = id;
    this.face(coat, N, A, B, C, D);
  }
  /** @param draw - Deterministic section traversal. @returns Draws grouped
   * by finish, each preserving its exact occurrence-indexed optical ranges. */
  pour(draw: () => void): GalleryMesh[] {
    const colors = palette(this.p.c),
      c = this.p.c,
      map = this.lod === 2 || !c.wear ? undefined : grain(this.lod, c.wear);
    return this.build(() => {
      draw();
      this.counting = false;
    }).map((b) => {
      const paint = b.id.slice("escape.".length) as Paint;
      const uv =
        map && stocks[paint] === "alloy"
          ? new Float32Array((b.positions.length * 2) / 3)
          : undefined;
      if (uv) {
        const pivot = this.p.run.a.at,
          X = this.p.vector(across),
          R = this.p.vector(along);
        for (let i = 0; i < b.positions.length; i += 3) {
          const pos = sub(
            [need(b.positions[i]), need(b.positions[i + 1]), need(b.positions[i + 2])],
            pivot,
          );
          const normal: Vec3 = [need(b.normals[i]), need(b.normals[i + 1]), need(b.normals[i + 2])];
          const axis = Math.abs(dot(normal, X)) > 0.68 ? R : X;
          // Periods are in metres. The long grain follows the face instead
          // of degenerating to a line when the room rotates ninety degrees.
          uv[(i * 2) / 3] = dot(pos, axis) / 2.1;
          uv[(i * 2) / 3 + 1] = (Math.abs(normal[1]) > 0.68 ? dot(pos, R) : pos[1]) / 0.86;
        }
        // The gallery samples a clamped 0..1 atlas, never a repeating
        // hardware sampler. Normalize each occurrence separately. A facet
        // contains duplicate indices, so the second pass must visit each
        // packed vertex ONCE, not each triangle corner.
        for (const range of b.surfaces) {
          let loU = Infinity,
            loV = Infinity,
            hiU = -Infinity,
            hiV = -Infinity,
            a = Infinity,
            z = 0;
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
            const j = need(b.indices[i]) * 2;
            a = Math.min(a, j);
            z = Math.max(z, j);
            const u = need(uv[j]),
              v = need(uv[j + 1]);
            loU = Math.min(loU, u);
            hiU = Math.max(hiU, u);
            loV = Math.min(loV, v);
            hiV = Math.max(hiV, v);
          }
          for (let j = a; j <= z; j += 2) {
            uv[j] = 0.005 + (0.99 * (need(uv[j]) - loU)) / Math.max(0.00001, hiU - loU);
            uv[j + 1] = 0.005 + (0.99 * (need(uv[j + 1]) - loV)) / Math.max(0.00001, hiV - loV);
          }
        }
      }
      return {
        part: "escape",
        material: key("finish." + paint),
        ...colors[paint],
        ...(map && uv ? { surfaceMap: { ...map, uv } } : {}),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces: b.surfaces.map((v) => ({ ...v, part: need(this.owners.get(v.slot)) })),
      };
    });
  }
}

/** Local machining plane. U,V span its face; N points into usable space.
 * Use an explicit normal rather than U×V so a mirrored bay can use exactly
 * the same contour, without reversing the order of its vertices. */
export class Plane {
  constructor(
    readonly w: Stock,
    readonly origin: Vec3,
    readonly u: Vec3,
    readonly v: Vec3,
    readonly n: Vec3,
  ) {}
  /** @returns Drawing-frame point after a normal displacement d in metres. */
  at(x: number, y: number, d = 0) {
    return add(add(add(this.origin, this.u, x), this.v, y), this.n, d);
  }
  /** @param loop - Convex plate in U,V. @param d - Front elevation.
   * @param back - Omit when painting; otherwise close all return faces.
   * @param solid - Include face and returns in the contact soup. */
  plate(
    id: string,
    role: Role,
    paint: Paint,
    loop: readonly Vec2[],
    d = 0,
    back?: number,
    solid = false,
  ) {
    const pts = loop.map(([x, y]) => this.at(x, y, d)),
      a = need(pts[0]);
    if (pts.length === 4)
      this.w.patch(id, role, paint, this.n, a, need(pts[1]), need(pts[2]), need(pts[3]), solid);
    else
      for (let i = 2; i < pts.length; i++)
        this.w.patch(id, role, paint, this.n, a, need(pts[i - 1]), need(pts[i]), undefined, solid);
    if (back === undefined) return;
    const mid = pts.reduce<Vec3>((p, q) => add(p, q, 1 / pts.length), [0, 0, 0]);
    for (let i = 0; i < pts.length; i++) {
      const p = need(pts[i]),
        q = need(pts[(i + 1) % pts.length]);
      this.w.patch(
        id,
        role,
        paint,
        sub(p, mid),
        p,
        q,
        add(q, this.n, back - d),
        add(p, this.n, back - d),
        solid,
      );
    }
  }
  /** @param x - U centre. @param y - V centre. @param width - U span.
   * @param height - V span. All dimensions are finished metres. */
  rect(
    id: string,
    role: Role,
    paint: Paint,
    x: number,
    y: number,
    width: number,
    height: number,
    d = 0,
    back?: number,
    solid = false,
  ) {
    if (!(width > 0.0001 && height > 0.0001)) throw RangeError("Collapsed gallery plate " + id);
    const l = x - width / 2,
      r = x + width / 2,
      b = y - height / 2,
      t = y + height / 2;
    this.plate(
      id,
      role,
      paint,
      [
        [l, b],
        [r, b],
        [r, t],
        [l, t],
      ],
      d,
      back,
      solid,
    );
  }
}
