import { sealAssetRecipe, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  GalleryMesh,
  GalleryStock,
  GeometryBatch,
  LocalPose,
  SurfaceRange,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { cross, joinTolerance, sub, unit, validPort } from "./index";
import type { Point, RoutePort } from "./index";

/** Appearance is independent of the underlying physical substance. */
export interface RouteFinish {
  /** Packed sRGB8 tint; no runtime renderer objects. */ readonly color: number;
  /** Physical material symbol without namespace. */ readonly substance: string;
  /** Microfacet roughness [0,1]; default unfinished 0.8. */ readonly roughness?: number;
  /** Metallic response [0,1]. */ readonly metallic?: number;
  /** Linear self-light multiplier. */ readonly emission?: number;
  /** Normalized amount of local surface wear. */ readonly weathering?: number;
}
/** @param key - Stable palette role, also used by bridges and mixed networks.
 * @param modelled - The skin carries individual transverse footway joints.
 * @param finish - Resolved substance. @returns Observer treatment, deliberately
 * outside the construction palette hash. Thin paint follows aggregate rather
 * than looking like a polished slab. Modelled footpath blocks do not get
 * another set of joints; only the continuous sidewalk strip needs them. */
function finishStock(
  key: string,
  finish: RouteFinish,
  modelled: boolean,
): Pick<GalleryMesh, "stock"> {
  if (key === "light" || finish.substance === "plant") return {};
  if (key === "walk") return { stock: modelled ? "concrete" : "paving" };
  if (key === "ballast" || key === "chips" || key === "shale") return { stock: "gravel" };
  const stock: GalleryStock | undefined = routeStock.get(finish.substance);
  return stock ? { stock } : {};
}
const routeStock = new Map<string, GalleryStock>([
  ["asphalt", "asphalt"],
  ["aggregate", "gravel"],
  ["gravel", "gravel"],
  ["earth", "gravel"],
  ["concrete", "concrete"],
  ["stone", "stone"],
  ["clay", "clay"],
  ["mortar", "concrete"],
  ["alloy", "metal"],
  ["metal", "metal"],
  ["steel", "metal"],
  ["timber", "timber"],
  ["rubber", "rubber"],
  ["ceramic", "ceramic"],
  ["resin", "marking"],
  ["paint", "marking"],
  ["polymer", "marking"],
]);

/** One opaque finish batch. Contiguous index ranges still own separate hit identities. */
interface Draw {
  /** Packed positions. */ p: number[];
  /** Faceted normals. */ n: number[];
  /** Counterclockwise index stream. */ i: number[];
  /** Index spans, not triangle numbers. */ surfaces: (SurfaceRange & { part: string })[];
}
const local = (s: string) => parseLocalId(s, "/routes");
const symbol = (s: string) => parseSymbol("routes:" + s, "/routes");
const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** Work limits, below the public SDK's prepared and CPU output ceilings. */
export const routeBudget = {
  triangles: 150000,
  bytes: 14 * 1024 * 1024,
  contacts: 100000,
  ranges: 8192,
};
/** @param p - CPU sample. @returns Coordinates exactly as used by picking and the GPU. */
const packed = (p: Point): Point => [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])];
/**
 * @param port - Rigid frame, columns [right, up, forward].
 * @returns XYZW unit quaternion. Choosing the largest diagonal candidate
 * avoids cancellation near a half-turn (the common case at start ports).
 */
function rotation(port: RoutePort): LocalPose["rotation"] {
  if (!validPort(port)) throw new RangeError("Invalid socket basis");
  const {
    right: [a, d, g],
    up: [b, e, h],
    forward: [c, f, i],
  } = port;
  if (a + e + i > 0) {
    const q = 2 * Math.sqrt(1 + a + e + i);
    return [(h - f) / q, (c - g) / q, (d - b) / q, q / 4];
  }
  if (a > e && a > i) {
    const q = 2 * Math.sqrt(1 + a - e - i);
    return [q / 4, (b + d) / q, (c + g) / q, (h - f) / q];
  }
  if (e > i) {
    const q = 2 * Math.sqrt(1 + e - a - i);
    return [(b + d) / q, q / 4, (f + h) / q, (c - g) / q];
  }
  const q = 2 * Math.sqrt(1 + i - a - e);
  return [(c + g) / q, (f + h) / q, q / 4, (d - b) / q];
}
/** @param v - Material record. @returns Validated sRGB tint. */
function color(v: RouteFinish): Point {
  if (
    !Number.isInteger(v.color) ||
    v.color < 0 ||
    v.color > 0xffffff ||
    ![v.roughness ?? 0, v.metallic ?? 0, v.weathering ?? 0].every((x) => x >= 0 && x <= 1) ||
    !Number.isFinite(v.emission ?? 0) ||
    (v.emission ?? 0) < 0
  )
    throw new RangeError("Invalid route finish");
  return [(v.color >> 16) / 255, ((v.color >> 8) & 255) / 255, (v.color & 255) / 255];
}
/** @param a - Least XYZ. @param b - Greatest XYZ. @param p - Sample. */
function include(a: [number, number, number], b: [number, number, number], p: Point) {
  for (const j of [0, 1, 2] as const) {
    a[j] = Math.min(a[j], p[j]);
    b[j] = Math.max(b[j], p[j]);
  }
}
/** Draw writer shared by roads, trails, bridges and rails. Renderer-free.
 * A physical contact soup has its own stable ordering, separate from optical
 * triangles. Decorative lines never become ledges in the collision mesh. */
export class RouteSkin {
  /** Explicit semantic vocabulary overrides keyed by local dotted label. */
  readonly types = new Map<string, string>();
  /** Physical triangles before packing. Use contactTri/Quad to append. */
  readonly contact: number[] = [];
  private readonly draws = new Map<string, Draw>();
  private readonly min: [number, number, number] = [Infinity, Infinity, Infinity];
  private readonly max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  private triangles = 0;
  private ranges = 0;
  /** @param prefix - Stable asset address. @param lod - Only requested level.
   * @param palette - Finish keys are id segments, never era or style switches. */
  constructor(
    readonly prefix: string,
    readonly lod: 0 | 1 | 2,
    readonly palette: Readonly<Record<string, RouteFinish>>,
  ) {
    local(prefix);
    if (![0, 1, 2].includes(lod)) throw new RangeError("Unsupported route LOD");
  }
  /** @param a - First structural point. @param b - Second. @param c - Third.
   * Reject zero-area triangles before advertising physical coverage. */
  contactTri(a: Point, b: Point, c: Point) {
    const A = packed(a),
      B = packed(b),
      C = packed(c);
    if (
      !(Math.hypot(...cross(sub(B, A), sub(C, A))) > 1e-12) ||
      ![...A, ...B, ...C].every(Number.isFinite)
    )
      throw new RangeError("Invalid contact triangle");
    if (this.contact.length >= 9 * routeBudget.contacts)
      throw new RangeError("Route contact budget exhausted");
    this.contact.push(...A, ...B, ...C);
  }
  /** @param a - First. @param b - Second. @param c - Third. @param d - Fourth.
   * A-C is always the common diagonal for both the visual and physical quad. */
  contactQuad(a: Point, b: Point, c: Point, d: Point) {
    this.contactTri(a, b, c);
    this.contactTri(a, c, d);
  }
  /** @param id - Dotted part address relative to prefix. @param paint - Finish.
   * @param a - First. @param b - Second. @param c - Third, CCW as seen from outside.
   * @param solid - Include in contacts ONLY for LOD-invariant faces.
   * Degenerate visual tips of tapered polygons do not own any index range. */
  tri(id: string, paint: string, a: Point, b: Point, c: Point, solid = false) {
    const A = packed(a),
      B = packed(b),
      C = packed(c);
    if (solid) this.contactTri(A, B, C);
    const axis = cross(sub(B, A), sub(C, A));
    if (Math.hypot(...axis) <= 1e-12) return;
    const n = unit(axis);
    if (++this.triangles > routeBudget.triangles)
      throw new RangeError("Route triangle budget exhausted");
    let draw = this.draws.get(paint);
    if (!draw) {
      if (!Object.hasOwn(this.palette, paint)) throw new RangeError("Unknown finish " + paint);
      draw = { p: [], n: [], i: [], surfaces: [] };
      this.draws.set(paint, draw);
    }
    const part = this.prefix + "." + id;
    const last = draw.surfaces.at(-1);
    if (last?.part === part)
      draw.surfaces[draw.surfaces.length - 1] = { ...last, indexCount: last.indexCount + 3 };
    else {
      if (++this.ranges > routeBudget.ranges)
        throw new RangeError("Route picking range budget exhausted");
      draw.surfaces.push({
        part,
        slot: local(part + "." + paint),
        firstIndex: draw.i.length,
        indexCount: 3,
      });
    }
    const k = draw.p.length / 3;
    draw.p.push(...A, ...B, ...C);
    draw.n.push(...n, ...n, ...n);
    draw.i.push(k, k + 1, k + 2);
    include(this.min, this.max, A);
    include(this.min, this.max, B);
    include(this.min, this.max, C);
  }
  /** @param id - Local part. @param paint - Finish. @param a - First.
   * @param b - Second. @param c - Third. @param d - Fourth, CCW.
   * @param solid - Include in invariant contact shell. */
  quad(id: string, paint: string, a: Point, b: Point, c: Point, d: Point, solid = false) {
    this.tri(id, paint, a, b, c, solid);
    this.tri(id, paint, a, c, d, solid);
  }
  /** @returns One indexed draw per used finish, with no dummy slots. */
  meshes(): GalleryMesh[] {
    return Array.from(this.draws, ([key, d]) => {
      const f = this.palette[key];
      if (!f) throw new RangeError("Missing finish");
      return {
        part: this.prefix,
        material: symbol(key),
        ...finishStock(key, f, this.lod === 0),
        color: color(f),
        roughness: f.roughness ?? 0.8,
        metallic: f.metallic ?? 0,
        emission: f.emission ?? 0,
        weathering: f.weathering ?? 0,
        positions: new Float32Array(d.p),
        normals: new Float32Array(d.n),
        indices: d.p.length / 3 <= 65536 ? new Uint16Array(d.i) : new Uint32Array(d.i),
        surfaces: d.surfaces.slice(),
      };
    });
  }
  /** @param signal - Abort before copying any large arrays.
   * @returns The exact resident geometry consumed by build(), before the
   * cryptographic recipe and SDK validation. Useful for a synchronous
   * feasibility check. No digest, publication or support is implied. */
  project(signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (!this.contact.length || !this.triangles)
      throw new RangeError("Empty route or missing physical surface");
    return { meshes: this.meshes(), contact: new Float32Array(this.contact) };
  }
  /**
   * @param ports - Outward physical boundaries in this asset frame.
   * @param inputs - Data-only recipe values, without runtime handles.
   * @param signal - Optional request fence.
   * @returns SDK-sealed resident geometry, precise slot coverage, immutable
   * collision digest and independent public-validator measurements. This is
   * not a World installation, support/load rating or dynamic traffic graph.
   */
  async build(ports: readonly RoutePort[], inputs: unknown, signal?: AbortSignal) {
    const { meshes, contact } = this.project(signal);
    const owner = local(this.prefix),
      parts = new Map<string, AssetPart>(),
      slots = new Map<string, SurfaceSlot>();
    const attachments = ports.map((p) => ({
      id: local(this.prefix + ".port." + p.id),
      part: owner,
      contract: symbol(p.surface),
      version: 1,
      required: true,
      tolerance: joinTolerance,
      pose: { position: p.center, rotation: rotation(p) },
    }));
    for (const [key, draw] of this.draws) {
      const finish = this.palette[key];
      if (!finish) throw new RangeError("Missing finish");
      for (const range of draw.surfaces) {
        const name = range.part.slice(this.prefix.length + 1);
        if (!parts.has(range.part)) {
          const type =
            this.types.get(name) ??
            name
              .split(".")
              .filter((v) => /^[a-z]/iu.test(v))
              .at(-1) ??
            "element";
          // Average the first triangle for a reproducible attachment-free local
          // reference on the actual part rather than the assembly origin.
          const point = (axis: number) => {
            const i = range.firstIndex * 3 + axis;
            return ((draw.p[i] ?? NaN) + (draw.p[i + 3] ?? NaN) + (draw.p[i + 6] ?? NaN)) / 3;
          };
          parts.set(range.part, {
            id: local(range.part),
            type: symbol(type),
            parent: owner,
            pose: { position: [point(0), point(1), point(2)], rotation: identity.rotation },
          });
        }
        if (!slots.has(range.slot))
          slots.set(range.slot, {
            id: range.slot,
            part: local(range.part),
            appearance: symbol(key),
            substance: symbol(finish.substance),
            optical: { kind: "opaque" },
          });
      }
    }
    const geometry: GeometryBatch[] = meshes.map((m, j) => {
      if (!m.normals || !m.surfaces) throw new RangeError("Unbound route geometry");
      return {
        id: local("draw." + String(j)),
        positions: m.positions,
        normals: m.normals,
        indices: m.indices,
        surfaces: m.surfaces,
        mapping: { kind: "triplanar", metresPerUnit: 1 },
      };
    });
    const [hash, packageDigest, dependencyFingerprint] = await Promise.all([
      crypto.subtle.digest("SHA-256", contact),
      canonicalHash(["routes:resident.v1", this.prefix]),
      canonicalHash([inputs, ports, this.palette, this.lod]),
    ]);
    signal?.throwIfAborted();
    const digest = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join(
      "",
    );
    const root = { id: owner, type: symbol(this.prefix), pose: identity };
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "exact",
      body: { kind: "static" },
      bounds: { min: [...this.min], max: [...this.max] },
      parts: [root, ...parts.values()],
      slots: [...slots.values()],
      attachments,
      supports: [],
      colliders: [
        {
          id: local(this.prefix + ".solid"),
          part: owner,
          response: "solid",
          pose: identity,
          shape: { kind: "mesh", digest },
        },
      ],
      fracture: { kind: "none", reason: symbol("staticInfrastructure") },
      // Per-resident exact picks are measured from the emitted ranges. Other
      // levels are not falsely certified as if they had already been built.
      lods: [0, 1, 2].map((level) => ({
        level,
        deviation: level === 0 ? 0 : level === 1 ? 0.45 : 2,
        maxTriangles: routeBudget.triangles,
        maxBytes: routeBudget.bytes,
        ports: attachments.map((p) => p.id),
        exactParts: level === this.lod ? Array.from(parts.values(), (p) => p.id) : [],
      })),
    };
    const recipe = await sealAssetRecipe({
      provider: symbol("resident"),
      outputType: root.type,
      catalog: packageDigest,
      packageDigest,
      dependencyFingerprint,
      recipeVersion: 1,
      construction,
      sections: ports,
    });
    const stats = validateBuiltAsset(recipe, {
      schemaVersion: 1,
      recipe: recipe.digest,
      geometry,
      level: this.lod,
    });
    signal?.throwIfAborted();
    return { meshes, contact, construction: recipe.construction, digest, recipe, stats };
  }
}
