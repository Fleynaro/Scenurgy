import {
  rotateVector,
  type AssetConstruction,
  type GalleryGeometryQuality as Tier,
  type AssetPart,
  type ColliderRecipe,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import { local, symbol, playSubstances, transmission, type Finish } from "./controls";
import { profileCost } from "./inspection";
import { Draw, cost, mix, pose, turn, type Section, type V, type Level } from "./section";

/** Semantic vocabulary shared across families. Occurrences get distinct addresses. */
export const roles = [
  "assembly",
  "footing",
  "step",
  "stem",
  "cap",
  "inlay",
  "plaque",
  "rim",
  "wall",
  "pool",
  "nozzle",
  "stream",
  "bowl",
  "post",
  "beam",
  "rafter",
  "brace",
  "lath",
  "bolt",
  "collar",
  "face",
  "hand",
  "tick",
  "hub",
  "cable",
  "seat",
  "back",
  "rung",
  "joint",
  "hoop",
  "strand",
  "pad",
  "board",
  "crossbar",
  "support",
  "marking",
  "sill",
  "hanger",
] as const;
/** Sculpture is installed in edition 1.1; the original eight operations retain
 * the same manifest and never claim to emit sculptural anatomy. */
export const sculptureRoles = [
  "shoe",
  "leg",
  "torso",
  "cloak",
  "sleeve",
  "book",
  "profile",
  "hair",
  "staff",
] as const;
/** Entry and wheel terminology is new in 1.2. Older worlds keep their
 * original symbol sets, not just their previous list of available links. */
export const rideRoles = [
  "axle", "spoke", "gondola", "window", "roof", "deck", "gate", "counter", "handrail", "frame",
] as const;
/** The 1.3 vocabulary is additive. Earlier pinned symbol lists do not change. */
export const carouselRoles = ["carriage", "carving", "drum", "saddle", "valance"] as const;
type Role = (typeof roles)[number] | (typeof sculptureRoles)[number] |
  (typeof rideRoles)[number] | (typeof carouselRoles)[number];
interface Detail {
  /** Largest visible level, all if unspecified. */ last?: Level;
  /** Request a stable physics proxy independent of current render detail. */ solid?: boolean;
  /** Radius ratio at end, never zero (a sharp tip would collapse a cap). */ taper?: number;
  /** Inner / outer ratio on a hollow round section. */ bore?: number;
  /** Orientation of vertical rectangular stock, radians. */ yaw?: number;
}
interface Feature {
  /** Original station centreline; never recovered from overlapping cut caps. */ path?: readonly V[];
  /** Stable addressed member. */ id: LocalId;
  /** Single semantic role; not its batch ID. */ role: Role;
  /** Group path in part hierarchy. */ group: string;
  /** Surface binding. */ finish: Finish;
  /** Largest visible LOD. */ last: Level;
  /** Contact classification. */ solid: boolean;
  /** Consecutive sections in a single surface range. */ sections: readonly [Section, ...Section[]];
}
/** @param a - Start in metres. @param b - End in metres.
 * @param radius - Round radius or rectangular half dimensions perpendicular to the chord.
 * @param d - Optional treatment. Azimuth points down the chord. Vertical
 * sections alone have a free yaw; the local Y axis always follows the chord. */
function section(a: V, b: V, radius: number | readonly [number, number], d: Detail): Section {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    l = Math.hypot(x, y, z),
    run = Math.hypot(x, z);
  const round = typeof radius === "number",
    [rx, rz] = round ? [radius, radius] : radius;
  const taper = d.taper ?? 1,
    bore = d.bore ?? 0;
  if (!(l > 1e-6 && rx > 0 && rz > 0 && taper > 0 && bore >= 0 && bore < 1 && (round || !bore)))
    throw RangeError("Collapsed stock section");
  const frame = pose(
    mix(a, b, 0.5),
    run === 0 ? (d.yaw ?? 0) : Math.atan2(z, x),
    Math.atan2(run, y),
  );
  return { frame, length: l, rx, rz, round, bore, taper };
}
/** @param s - Analytical section. @returns Local full dimensions conservative for both caps. */
const size = (s: Section): V => [
  2 * s.rx * Math.max(s.taper, 1),
  s.length,
  2 * s.rz * Math.max(s.taper, 1),
];
/** Static workshop. Each provider request owns a fresh plan with no references to a World or graphics API. */
export class Fixture {
  private readonly features: Feature[] = [];
  private readonly feet = new Map<string, V>();
  private readonly ports = new Map<string, V>();
  /** @param key - Contact address. @param point - Contact with the host's support plane. */
  foot(key: string, point: V) {
    if (this.feet.has(key)) throw Error("Duplicate support");
    this.feet.set(key, point);
  }
  /** @param key - Datum address. @param point - Optional host reference without placement. */
  datum(key: string, point: V) {
    if (this.ports.has(key)) throw Error("Duplicate datum");
    this.ports.set(key, point);
  }
  /** @param key - Dotted group and occurrence. @param role - Semantic type.
   * @param finish - Optical stock. @param a - First cap. @param b - Last cap.
   * @param radius - Round radius or rectangular half sizes. @param detail - Optional section modifiers. */
  bar(
    key: string,
    role: Role,
    finish: Finish,
    a: V,
    b: V,
    radius: number | readonly [number, number],
    detail: Detail = {},
  ) {
    this.record(key, role, finish, [section(a, b, radius, detail)], detail);
  }
  /** @param key - Member path. @param role - Semantic type. @param finish - Surface family.
   * @param at - Asset centre. @param span - Full XYZ dimensions. @param d - Optional treatment. */
  box(key: string, role: Role, finish: Finish, at: V, span: V, d: Detail = {}) {
    const [x, y, z] = at,
      [w, h, t] = span;
    this.bar(key, role, finish, [x, y - h / 2, z], [x, y + h / 2, z], [w / 2, t / 2], d);
  }
  /** @param key - One curved cord or jet. @param role - Role.
   * @param finish - Surface family. @param path - Ordered chord junctions.
   * @param r - Radius. @param last - Last visible LOD.
   * Chords extend by a fraction of the radius at internal joints to avoid
   * daylight between narrow sections. No contact is claimed for soft stock. */
  strand(key: string, role: Role, finish: Finish, path: readonly V[], r: number, last: Level = 2) {
    const cuts: Section[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      if (!a || !b) throw Error("Missing strand station");
      const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const join = Math.min(0.3, (0.6 * r) / length);
      cuts.push(
        section(
          mix(a, b, i === 1 ? 0 : -join),
          mix(a, b, i === path.length - 1 ? 1 : 1 + join),
          r,
          {},
        ),
      );
    }
    const first = cuts.shift();
    if (!first) throw Error("Empty strand");
    this.record(key, role, finish, [first, ...cuts], { solid: false, last }, path);
  }
  /** @param key - Unique path. @param role - Named type. @param finish - Substrate/appearance.
   * @param sections - Emission plan. @param detail - Contact and visibility policy. */
  private record(
    key: string,
    role: Role,
    finish: Finish,
    sections: Feature["sections"],
    detail: Detail,
    path?: readonly V[],
  ) {
    const group = key.split(".")[0];
    if (!group || group === key) throw Error("Member needs an assembly");
    const last = detail.last ?? 2;
    this.features.push({
      id: local(key),
      group,
      role,
      finish,
      sections,
      ...(path && { path }),
      last,
      solid: detail.solid ?? (last === 2 && finish !== "water" && finish !== "cord"),
    });
  }
  /** @param id - Catalog object key. @param kg - Nominal supported fixture mass.
   * @param inspection - Separate, quality-independent editor reservation. No change to native facts.
   * @returns LOD-independent SDK contract. Plan only; no mesh arrays are allocated. */
  describe(id: string, kg: number, inspection = false): AssetConstruction {
    const root = local("fixture"),
      zero = pose([0, 0, 0]);
    const parts: AssetPart[] = [{ id: root, type: symbol("kind." + id), pose: zero }],
      slots: SurfaceSlot[] = [],
      colliders: ColliderRecipe[] = [];
    const groups = new Set<string>();
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    if (!this.feet.size || !this.ports.size || !this.features.length)
      throw Error("Incomplete fixture");
    for (const f of this.features) {
      const parent = local("group." + f.group);
      if (!groups.has(f.group)) {
        groups.add(f.group);
        parts.push({ id: parent, type: symbol("part.assembly"), pose: zero, parent: root });
      }
      const s = f.sections[0],
        pass = transmission(f.finish);
      // A flexible multi-chord feature has asset-space stations rather than
      // pretending all its sections share the first chord's orientation.
      parts.push({
        id: f.id,
        parent,
        type: symbol("part." + f.role),
        pose: f.sections.length === 1 ? s.frame : zero,
      });
      slots.push({
        id: f.id,
        part: f.id,
        appearance: symbol("finish." + f.finish),
        substance: symbol("substance." + playSubstances[f.finish]),
        optical: pass ? { kind: "transmissive", transmittance: pass } : { kind: "opaque" },
      });
      for (const part of f.sections) {
        const [x, y, z] = size(part),
          { position, rotation } = part.frame;
        const u = rotateVector([x / 2, 0, 0], rotation),
          v = rotateVector([0, y / 2, 0], rotation),
          w = rotateVector([0, 0, z / 2], rotation);
        for (const axis of [0, 1, 2] as const) {
          // Absolute-axis projections of the local OBB bound every tessellation.
          const ext = Math.abs(u[axis]) + Math.abs(v[axis]) + Math.abs(w[axis]);
          min[axis] = Math.min(min[axis], position[axis] - ext);
          max[axis] = Math.max(max[axis], position[axis] + ext);
        }
      }
      if (!f.solid) continue;
      if (!s.bore) {
        colliders.push({
          id: f.id,
          part: f.id,
          response: "solid",
          pose: zero,
          shape: { kind: "box", size: size(s) },
        });
      } else {
        // Fixed annular collision policy: a single box would falsely block
        // the hoop opening. Sixteen tangent rectangles cover each outside
        // arc; the inner chord uses cos(pi/n), including the coarsest mesh.
        const n = 16,
          outer = s.rx * Math.max(1, s.taper),
          inner = s.rx * s.bore * Math.min(1, s.taper) * Math.cos(Math.PI / n);
        for (let i = 0; i < n; i++) {
          const a = (turn * i) / n,
            r = (outer + inner) / 2;
          colliders.push({
            id: local(f.id + ".arc." + String(i)),
            part: f.id,
            response: "solid",
            pose: pose([r * Math.cos(a), 0, r * Math.sin(a)], a),
            shape: {
              kind: "box",
              size: [outer - inner, s.length, 2 * outer * Math.sin(Math.PI / n)],
            },
          });
        }
      }
    }
    const supports = Array.from(this.feet, ([key, p]) => ({
      id: local("ground." + key),
      part: root,
      pose: pose(p),
      contract: symbol("ground"),
      version: 1,
      tolerance: 0.002,
      required: true,
      mode: "requiresSupport" as const,
      loadNewtons: (kg * 9.81) / this.feet.size,
    }));
    const attachments = Array.from(this.ports, ([key, p]) => ({
      id: local("datum." + key),
      part: root,
      pose: pose(p),
      contract: symbol("datum"),
      version: 1,
      tolerance: 0.002,
      required: false,
    }));
    const ports = [...supports, ...attachments].map((p) => p.id);
    // A dropped feature may span the object. Use a conservative diagonal
    // rather than misrepresenting a radial sampling error as its deviation.
    const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const lods = ([0, 1, 2] as const).map((level) => {
      const exactParts: LocalId[] = [];
      let maxTriangles = 0,
        vertices = 0;
      for (const f of this.features)
        if (level <= f.last) {
          exactParts.push(f.id);
          for (const section of f.sections) {
            const c = cost(section, level);
            maxTriangles += c.triangles;
            vertices += c.vertices;
          }
        }
      return {
        level,
        ports,
        exactParts,
        deviation: level ? diagonal : 0,
        // All high profiles use a shared vertex strip and at most two
        // split end seams per stock. Under 2 vertices/triangle, so even
        // 32-bit indices fit within 60 B per triangle at the gallery cap.
        maxTriangles: inspection && level === 0 ? 50000 : maxTriangles,
        maxBytes: inspection && level === 0 ? 50000 * 60 : vertices * 24 + maxTriangles * 12,
      };
    });
    return {
      schemaVersion: 1,
      body: { kind: "static" },
      bounds: { min, max },
      accuracy: "conservative",
      parts,
      slots,
      colliders,
      supports,
      attachments,
      lods,
      fracture: { kind: "none", reason: symbol("static-only") },
    };
  }
  /** @param tier - An inspection preference, never a semantic dimension.
   * @param limit - Hard single-fixture allocation ceiling. Fail over as a
   * whole: never drop a late cord, nozzle or seating surface for detail. */
  inspectionTier(tier: Tier, limit: number): Tier {
    while (tier === "ultra" || tier === "high") {
      let count = 0;
      for (const f of this.features) {
        count += profileCost(f.sections[0], f.role, f.path, tier);
        if (count > limit) break;
      }
      if (count <= limit) return tier;
      tier = tier === "ultra" ? "high" : "standard";
    }
    return tier;
  }
  /** @param level - Requested LOD. @param signal - Cancel between logical features.
   * @param tier - Resolved, measured editor profile for Near only. */
  build(level: Level, signal: AbortSignal, tier: Tier = "standard") {
    const batches = new Map<Finish, Draw>();
    for (const f of this.features)
      if (f.last >= level) {
        signal.throwIfAborted();
        const d = batches.get(f.finish) ?? new Draw();
        d.add(f.id, f.sections, level, tier, f.role, f.path);
        batches.set(f.finish, d);
      }
    return Array.from(batches, ([key, draw]) => draw.seal(key));
  }
}
