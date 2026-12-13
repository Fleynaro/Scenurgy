import { metricChart } from "../../shared/metric-uv";
import {
  GallerySurfaceMapBudget,
  type AssetConstruction,
  type AssetPart,
  type GalleryMesh,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
// The previous ship already has orthonormal sheet jigs. Only the pure maths is
// shared: no turbolift palettes, geometry, semantics or registrations are used.
import { type Plane, at, bevel, type Loop } from "../../invisible-hand/turbolifts/stock";
import { grades, local, key, type Finish, type Role } from "./identity";
import type { Cabin, Detail } from "./controls";
export {
  Plane,
  bevel,
  deck,
  overhead,
  side,
  aft,
  oval,
  tau,
} from "../../invisible-hand/turbolifts/stock";

/** Material response, not illumination. A grey skin remains painted dielectric
 * next to the polished edge, even when their RGB values coincide. */
function palette(c: Cabin) {
  const paint = (v: number, metallic: number, roughness: number, emission = 0) => {
    const ch = (s: number) => ((v >>> s) & 255) / 255;
    return { color: [ch(16), ch(8), ch(0)] as Vec3, metallic, roughness, emission };
  };
  return {
    skin: paint(c.enamel, 0.11, c.roughness),
    panel: paint(0x6a737c, 0.2, 0.46),
    trim: paint(c.edge, 0.39, 0.46),
    deck: paint(c.floor, 0.24, c.roughness),
    steel: paint(0xc6cbd2, 0.82, 0.29),
    seam: paint(0x171c21, 0.02, 0.79),
    console: paint(0x0a1824, 0.08, 0.35),
    lens: paint(c.lamp, 0, 0.27, c.gain),
    telltale: paint(c.signal, 0, 0.33, c.gain),
    blue: paint(0x32caff, 0, 0.28, c.gain),
    pane: {
      ...paint("tint" in c ? c.tint : 0, 0.01, 0.15),
      opacity: "opacity" in c ? c.opacity : 0.3,
    },
  };
}
/** One shared grain tile per module. Derive chart coordinates from physical
 * planes, not camera or emitter position. Keep the full metric derivative, even
 * across a 128 m corridor. Wrapping panel endpoints collapses a long quad
 * into a constant texel stripe whenever it spans an integer tile count. */
function tile(lod: Detail, wear: number) {
  const size = lod === 0 ? 128 : 64;
  const rgba = new Uint8Array(size * size * 4);
  // Cold rolling leaves short directional streaks, not a uniform dark line
  // across an entire wall. Mix both axes before choosing each fleck. A
  // streak is at most eight texels long and is staggered for each row.
  const fleck = (x: number, y: number) => {
    let k = Math.imul(x + 31, 0x87c37b91) ^ Math.imul(y + 59, 0x4cf5ad43);
    k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
    return (Math.imul(k ^ (k >>> 15), 0x846ca68b) >>> 24) / 255;
  };
  for (let y = 0; y < size; y++) {
    const phase = Math.floor(7 * fleck(3, y));
    for (let x = 0; x < size; x++) {
      const i = 4 * (x + y * size);
      const brush = fleck((x + phase) % size >> 3, y);
      const tooth = fleck(x, y + 137);
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 255 - Math.round((41 * tooth + 17 * brush) * wear);
      rgba[i + 3] = 255;
    }
  }
  return (p: Float32Array, n: Float32Array) => {
    const uv = metricChart(p, n, 0.4);
    return {
      width: size,
      height: size,
      rgba,
      uv,
      repeatV: true as const,
      grain: 0.82 * Math.sqrt(wear),
    };
  };
}
/** Authored shell thickness; all four seams measure from the *outside* of
 * this return, so wall widths never get added to fitted corridor lengths. */
export const skin = 0.16;
export type Side = "fore" | "aft" | "port" | "starboard";
type Channel = Finish | `lid.${Finish}`;
const budget = { maxTriangles: 130000, maxBytes: 12 * 1024 ** 2, maxRecords: 16000 };
/** The same sheet grammar makes deck risers, bulkheads, ribs and round
 * evacuation sockets. Optical bevels own real triangles; adhesion-scale trims
 * never become trip hazards. Contacts are wound, static XYZ soup in metres. */
export class Stock<C extends Cabin = Cabin> extends Facets<C, Channel> {
  readonly parts: AssetPart[] = [{ id: local("bay"), type: key("part.compartment"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly outlets = new Map<Side, Socket>();
  private readonly bindings = new Map<string, string>();
  private readonly positions = new Map<string, Vec3>();
  private readonly solids: number[] = [];
  private sizing = true;
  /** Only the inspection filter can hide these draws. */
  lid = false;
  constructor(
    readonly c: C,
    readonly lod: Detail,
  ) {
    super("bay", c, lod, 1);
  }
  /** Publish only genuine cuts. Yaw is Levels +X towards +Z; attach to the
   * root to keep precise floor coordinates independent of jamb ornament. */
  socket(via: Side, at: Vec3, yaw: number) {
    if (this.sizing)
      this.outlets.set(via, {
        via,
        at,
        yaw,
        width: this.c.doorWidth,
        height: this.c.doorHeight,
        profile: "square",
      });
  }
  /** @param role - A recognizable part. @param where - A datum in module space.
   * Local parent differences preserve true hit locations after whole-ship fits. */
  private own(id: string, role: Role, where: Vec3) {
    if (this.positions.has(id)) return;
    let parent = id;
    while (parent.includes(".")) {
      parent = parent.slice(0, parent.lastIndexOf("."));
      if (this.positions.has(parent)) break;
    }
    const at = this.positions.get(parent),
      [x, y, z] = at ?? fixed.position;
    this.positions.set(id, where);
    this.parts.push({
      id: local(id),
      parent: local(at ? parent : "bay"),
      type: key("part." + role),
      pose: { position: [where[0] - x, where[1] - y, where[2] - z], rotation: fixed.rotation },
    });
  }
  /** @param solid - Also use the authored facet for physical contact. A
   * separate winding test ensures correct contact even for inverted hoop lips. */
  faceAt(
    id: string,
    role: Role,
    t: Finish,
    n: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    const channel: Channel = this.lid ? `lid.${t}` : t;
    if (this.sizing) {
      if (solid) {
        const u = b[0] - a[0],
          v = b[1] - a[1],
          w = b[2] - a[2],
          x = c[0] - a[0],
          y = c[1] - a[1],
          z = c[2] - a[2];
        const flip = (v * z - w * y) * n[0] + (w * x - u * z) * n[1] + (u * y - v * x) * n[2] < 0;
        this.solids.push(...a, ...(flip ? c : b), ...(flip ? b : c));
        if (d) this.solids.push(...a, ...(flip ? d : c), ...(flip ? c : d));
      }
      const s = id + "." + channel;
      if (!this.bindings.has(s)) {
        this.own(id, role, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
        this.bindings.set(s, id);
        this.slots.push({
          id: local(s),
          part: local(id),
          appearance: key("finish." + t),
          substance: key("substance." + grades[t]),
          optical:
            t === "pane" && "opacity" in this.c
              ? { kind: "transmissive", transmittance: 1 - this.c.opacity }
              : { kind: "opaque" },
        });
      }
    }
    this.owner = id;
    this.face(channel, n, a, b, c, d);
  }
  /** A closed contour can be a reveal (negative depth), a proud edge
   * (positive depth), or a flat annulus. Pairs must use the same station count. */
  ring(
    p: Plane,
    id: string,
    role: Role,
    t: Finish,
    r: Loop,
    q: Loop,
    start: number,
    end: number,
    solid = false,
  ) {
    if (r.length !== q.length) throw RangeError("Unmatched deck contours");
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length,
        a = at(r, i),
        b = at(r, j);
      const axis = (k: 0 | 1 | 2) =>
        Math.sign(end - start) * ((b[1] - a[1]) * p.u[k] + (a[0] - b[0]) * p.v[k]);
      this.faceAt(
        id,
        role,
        t,
        end === start ? p.n : [axis(0), axis(1), axis(2)],
        p.p(...a, start),
        p.p(...b, start),
        p.p(...at(q, j), end),
        p.p(...at(q, i), end),
        solid,
      );
    }
  }
  /** Centred, convex panel against an existing receiver. Side returns may
   * taper; planar overlays cost two triangles for the common rectangular case. */
  plate(p: Plane, id: string, role: Role, t: Finish, r: Loop, depth = 0, solid = false, top = r) {
    if (!(r.length >= 3)) throw RangeError("Collapsed plate");
    if (this.sizing) this.own(id, role, p.p(0, 0, depth * 0.5));
    if (depth) this.ring(p, id, role, t, r, top, 0, depth, solid);
    const pt = (i: number) => p.p(...at(top, i), depth);
    if (top.length === 4) this.faceAt(id, role, t, p.n, pt(0), pt(1), pt(2), pt(3), solid);
    else
      for (let i = 0; i < top.length; i++)
        this.faceAt(
          id,
          role,
          t,
          p.n,
          p.p(0, 0, depth),
          pt(i),
          pt((i + 1) % top.length),
          undefined,
          solid,
        );
  }
  /** A radius of zero keeps structural corners square at every LOD. */
  pad(
    p: Plane,
    id: string,
    role: Role,
    t: Finish,
    w: number,
    h: number,
    depth = 0,
    r = 0,
    solid = false,
  ) {
    if (!(w > 0 && h > 0)) throw RangeError("Impossible deck panel: " + id);
    this.plate(p, id, role, t, bevel(w, h, r, solid || this.lod === 0 ? 2 : 1), depth, solid);
  }
  /** @param draw - Pure geometry pass. Collision digest and structural
   * ownership come from intact geometry, not the removable preview roof. */
  async finishBay(draw: () => void) {
    const paint = palette(this.c),
      texture = this.lod === 2 || !this.c.wear ? undefined : tile(this.lod, this.c.wear);
    const complete: GalleryMesh[] = [],
      meshes: GalleryMesh[] = [],
      atlas = new GallerySurfaceMapBudget();
    let bytes = 0,
      triangles = 0;
    for (const b of this.build(() => {
      draw();
      this.sizing = false;
    })) {
      const lid = b.id.startsWith("bay.lid."),
        t = b.id.slice(lid ? 8 : 4) as Finish;
      const surfaceMap =
        texture && grades[t] === "alloy" ? texture(b.positions, b.normals) : undefined;
      const mesh: GalleryMesh = {
        part: "bay",
        material: key("finish." + t),
        ...paint[t],
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        ...(surfaceMap ? { surfaceMap } : {}),
        surfaces: b.surfaces.map((s) => {
          const part = this.bindings.get(s.slot);
          if (!part) throw RangeError("Orphan deck facet");
          return { ...s, part };
        }),
      };
      complete.push(mesh);
      if (!lid || !this.c.cutaway) meshes.push(mesh);
      bytes +=
        b.positions.byteLength +
        b.normals.byteLength +
        b.indices.byteLength +
        atlas.bytes(surfaceMap, b.positions.length / 3);
      triangles += b.indices.length / 3;
    }
    if (
      bytes > budget.maxBytes ||
      triangles > budget.maxTriangles ||
      this.slots.length + this.parts.length > budget.maxRecords
    )
      throw RangeError("Compartment budget exhausted");
    const contact = new Float32Array(this.solids),
      digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
    const attachments = Array.from(this.outlets, ([id, s]) => passageAttachment("bay", id, s));
    const { width, length, height } = this.c;
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "conservative",
      bounds: {
        min: [-width / 2, -skin, -length / 2],
        max: [width / 2, height + skin, length / 2],
      },
      body: { kind: "static" },
      parts: this.parts,
      slots: this.slots,
      attachments,
      supports: [],
      fracture: { kind: "none", reason: key("fixed") },
      colliders: [
        {
          id: local("structure"),
          part: local("bay"),
          response: "solid",
          pose: fixed,
          shape: { kind: "mesh", digest },
        },
      ],
      lods: [0, 0.08, 0.32].map((deviation, level) => ({
        level,
        deviation,
        maxBytes: budget.maxBytes,
        maxTriangles: budget.maxTriangles,
        ports: attachments.map((p) => p.id),
        exactParts: level === this.lod ? Array.from(this.positions.keys(), local) : [],
      })),
    };
    return {
      construction,
      complete,
      meshes,
      contact,
      outlets: this.outlets,
      facts: {
        LOD: this.lod,
        Apertures: attachments.length,
        Triangles: triangles,
        Bytes: bytes,
        Parts: this.parts.length,
      },
    };
  }
}
