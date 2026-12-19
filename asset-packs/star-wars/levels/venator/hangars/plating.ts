import {
  GallerySurfaceMapBudget,
  type AssetConstruction,
  type AssetPart,
  type GalleryMesh,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { mainHangarDefaults } from "../../invisible-hand/main-hangar/controls";
import { finishes, patina } from "../../invisible-hand/main-hangar/material";
import {
  stock,
  key,
  local,
  need,
  type Role,
  type Coating,
} from "../../invisible-hand/main-hangar/identity";
import {
  along,
  fore,
  up,
  plus,
  minus,
  cross,
  type Loop,
  type UV,
} from "../../invisible-hand/main-hangar/metal";
import type { HangarPlan, HangarLod } from "./plan";

export const down: Vec3 = [0, -1, 0],
  back: Vec3 = [0, 0, -1];
/** Bounds count intact geometry, not the survey subset. Maps are measured once per shared atlas. */
export const hangarBudget = {
  maxTriangles: 95000,
  maxBytes: 13 * 1024 * 1024,
  maxRecords: 25000,
  maxDraws: 16,
};
/** Material-batched stock aligned to the pack's existing alloy, lens and field contracts.
 * Each physical surface is emitted once per sizing/write pass. Contact data comes
 * only from load-bearing facets and is independent of detail meshes and shaders. */
export class HangarStock extends Facets<HangarPlan, Coating> {
  readonly parts: AssetPart[] = [{ id: local("main"), type: key("part.shell"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly solid: number[] = [];
  private readonly positions = new Map<string, Vec3>([["main", fixed.position]]);
  private readonly owners = new Map<string, string>();
  private sizing = true;
  constructor(
    readonly p: HangarPlan,
    readonly lod: HangarLod,
  ) {
    super("main", p, lod, 1);
  }
  /** @param id - Stable local path. @param role - Registered component type.
   * @param at - Assembly datum, made relative to the nearest installed ancestor. */
  anchor(id: string, role: Role, at: Vec3) {
    if (!this.sizing || this.positions.has(id)) return;
    let parent = id;
    while (!this.positions.has(parent))
      parent = parent.includes(".") ? parent.slice(0, parent.lastIndexOf(".")) : "main";
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { position: minus(at, need(this.positions.get(parent))), rotation: fixed.rotation },
    });
    this.positions.set(id, at);
  }
  /** @param n - Preferred outward half-space; the same diagonal test is
   * used in Facets for optical winding. @param solid - Keep a physical triangle
   * even when removing the flush cosmetic detailing at a coarser LOD. */
  skin(
    id: string,
    role: Role,
    coat: Coating,
    n: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    if (this.sizing) {
      this.anchor(id, role, plus(a, minus(c, a), 0.5));
      const slot = id + "." + coat;
      if (!this.owners.has(slot)) {
        this.owners.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + coat),
          substance:
            stock[coat] === "field" ? key("field") : parseSymbol("star-wars:" + stock[coat], ""),
          optical:
            coat === "field"
              ? { kind: "transmissive", transmittance: 1 - this.p.c.opacity }
              : { kind: "opaque" },
        });
      }
      if (solid) {
        const v = cross(minus(b, d ?? a), minus(c, a)),
          flip = v[0] * n[0] + v[1] * n[1] + v[2] * n[2] < 0;
        this.solid.push(...a, ...(flip ? c : b), ...(flip ? b : c));
        if (d) this.solid.push(...a, ...(flip ? d : c), ...(flip ? c : d));
      }
    }
    this.owner = id;
    this.face(coat, n, a, b, c, d);
  }
  /** @param draw - Pure replay of the same design. Use only the common paint
   * channels, never the other hangar's planner or geometry. The red door uses
   * the reserved lacquer batch, not simulated luminous red light. */
  pour(draw: () => void): GalleryMesh[] {
    const finish = { ...mainHangarDefaults, ...this.p.c };
    const palette = finishes(finish),
      map = this.lod < 2 ? patina(finish, this.lod) : undefined;
    return this.build(() => {
      draw();
      this.sizing = false;
    }).map((b) => {
      const coat = b.id.slice("main.".length) as Coating;
      const rgb = this.p.c.red;
      return {
        part: "main",
        material: key("finish." + coat),
        ...palette[coat],
        // Atmosphere is visible but is not a wall in the space simulation.
        ...(coat === "field" && { nonSolid: true as const }),
        ...(coat === "brass"
          ? {
              color: [
                ((rgb >> 16) & 255) / 255,
                ((rgb >> 8) & 255) / 255,
                (rgb & 255) / 255,
              ] as const,
              metallic: 0.22,
            }
          : {}),
        ...(map && stock[coat] === "alloy" ? map(b) : {}),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces: b.surfaces.map((s) => ({ ...s, part: need(this.owners.get(s.slot)) })),
      };
    });
  }
  /** @param meshes - Complete optical result. @returns Static digest pinned
   * to the original local-space stream, suitable for LevelAssembly.append. */
  async seal(meshes: GalleryMesh[]) {
    const { p, lod } = this,
      contact = new Float32Array(this.solid),
      atlas = new GallerySurfaceMapBudget();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const attachments = p.flight ? [p.port, p.flight] : [p.port];
    let triangles = 0,
      bytes = contact.byteLength;
    for (const m of meshes) {
      triangles += m.indices.length / 3;
      bytes +=
        m.positions.byteLength +
        m.indices.byteLength +
        need(m.normals).byteLength +
        (m.colors?.byteLength ?? 0) +
        atlas.bytes(m.surfaceMap, m.positions.length / 3);
    }
    if (
      !contact.length ||
      triangles > hangarBudget.maxTriangles ||
      bytes > hangarBudget.maxBytes ||
      meshes.length > hangarBudget.maxDraws ||
      this.parts.length + this.slots.length + attachments.length + 4 > hangarBudget.maxRecords
    )
      throw RangeError("Hangar stock exceeds room budget");
    const exact = [...new Set(this.slots.map((s) => s.part))];
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "conservative",
      bounds: p.limits,
      body: { kind: "static" },
      parts: this.parts,
      slots: this.slots,
      attachments,
      supports: [],
      fracture: { kind: "none", reason: key("rigid") },
      colliders: [
        {
          id: local("hangar"),
          part: local("main"),
          pose: fixed,
          response: "solid",
          shape: { kind: "mesh", digest },
        },
      ],
      lods: [0, 0.18, 0.56].map((deviation, level) => ({
        level,
        deviation,
        maxTriangles: hangarBudget.maxTriangles,
        maxBytes: hangarBudget.maxBytes,
        ports: attachments.map((a) => a.id),
        exactParts: level === lod ? exact : [],
      })),
    };
    return {
      contact,
      construction,
      facts: {
        LOD: lod,
        Triangles: triangles,
        "Stock bytes": bytes,
        "Semantic parts": this.parts.length,
        "Contact faces": contact.length / 9,
        Aprons: p.c.pads * (p.c.paired ? 2 : 1),
      },
    };
  }
}

/** Rectangular outline, optionally clipped at each corner. Nonnegative clips
 * can never invert the long edges, even on heavily compressed aprons. */
export function rect(x: number, y: number, w: number, h: number, clip = 0): Loop {
  const l = x - w / 2,
    r = x + w / 2,
    b = y - h / 2,
    t = y + h / 2,
    k = Math.min(clip, w * 0.42, h * 0.42);
  if (!(w > 0 && h > 0)) throw RangeError("Inverted hangar plate");
  return k > 0
    ? [
        [l + k, b],
        [r - k, b],
        [r, b + k],
        [r, t - k],
        [r - k, t],
        [l + k, t],
        [l, t - k],
        [l, b + k],
      ]
    : [
        [l, b],
        [r, b],
        [r, t],
        [l, t],
      ];
}
/** Independent upright, side and horizontal drawing planes. Coordinates
 * (u,v) are metres; signed d runs along the chosen surface normal. */
export class Sheet {
  constructor(
    readonly w: HangarStock,
    readonly U: Vec3,
    readonly V: Vec3,
    readonly N: Vec3,
  ) {}
  /** @returns Local room XYZ without a renderer/world transform. */
  at(u: number, v: number, d: number): Vec3 {
    return [0, 1, 2].map(
      (i) => need(this.U[i]) * u + need(this.V[i]) * v + need(this.N[i]) * d,
    ) as [number, number, number];
  }
  /** @param loop - Convex stock. One fan suffices; four corners use the shared quad emitter. */
  panel(id: string, role: Role, coat: Coating, loop: Loop, d: number, solid = false) {
    const [a, b, c, e] = loop.map(([x, y]) => this.at(x, y, d));
    if (loop.length <= 4) this.w.skin(id, role, coat, this.N, need(a), need(b), need(c), e, solid);
    else
      for (let i = 2; i < loop.length; i++) {
        const r = need(loop[i - 1]),
          s = need(loop[i]);
        this.w.skin(
          id,
          role,
          coat,
          this.N,
          need(a),
          this.at(...r, d),
          this.at(...s, d),
          undefined,
          solid,
        );
      }
  }
  /** @param inner - Matching loop in the same winding. @param end - Signed
   * extrusion depth; a displaced loop also supports ramps and return faces.
   * @param inside - Normals point toward the void in the middle of the loop. */
  band(
    id: string,
    role: Role,
    coat: Coating,
    outer: Loop,
    inner: Loop,
    d: number,
    end = d,
    solid = false,
    inside = false,
  ) {
    const center = outer.reduce<Vec3>(
      (a, b) => plus(a, this.at(...b, d), 1 / outer.length),
      [0, 0, 0],
    );
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length,
        a = this.at(...need(outer[i]), d),
        b = this.at(...need(outer[j]), d);
      const n = end === d ? this.N : inside ? minus(center, a) : minus(a, center);
      this.w.skin(
        id,
        role,
        coat,
        n,
        a,
        b,
        this.at(...need(inner[j]), end),
        this.at(...need(inner[i]), end),
        solid,
      );
    }
  }
  /** @param root - Stable part address. @param depth - Front plane in metres.
   * @param foot - Optional flush rear plane, not another coplanar optical face. */
  plate(
    root: string,
    role: Role,
    coat: Coating,
    u: number,
    v: number,
    width: number,
    height: number,
    depth: number,
    foot?: number,
    clip = 0,
    solid = false,
  ) {
    const loop = rect(u, v, width, height, clip);
    this.panel(root, role, coat, loop, depth, solid);
    if (foot !== undefined) this.band(root, role, coat, loop, loop, depth, foot, solid);
  }
  /** @param a - First centreline end. @param b - Second end. @param width -
   * Physical strip breadth perpendicular to the line, not a pixel stroke. */
  stripe(id: string, role: Role, coat: Coating, a: UV, b: UV, width: number, d: number) {
    const du = b[0] - a[0],
      dv = b[1] - a[1],
      k = width / (2 * Math.hypot(du, dv));
    const offset = (p: UV, s: number): UV => [p[0] - dv * k * s, p[1] + du * k * s];
    this.panel(id, role, coat, [offset(a, -1), offset(b, -1), offset(b, 1), offset(a, 1)], d);
  }
}
export const floor = (w: HangarStock) => new Sheet(w, along, fore, up);
export const roof = (w: HangarStock) => new Sheet(w, along, fore, down);
export const endWall = (w: HangarStock, dir: -1 | 1) =>
  new Sheet(w, along, up, dir === -1 ? fore : back);
export const sideWall = (w: HangarStock, dir: -1 | 1) => new Sheet(w, fore, up, [-dir, 0, 0]);
