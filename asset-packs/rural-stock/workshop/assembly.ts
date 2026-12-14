import type {
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  SurfaceSlot,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import { key, local, substances, transmission, type Stock } from "./settings";
import {
  piece,
  Draw,
  sectors,
  Y,
  plus,
  type V,
  type Profile,
  type Piece,
  type Detail,
} from "./stock";

/** A role describes a physical surface owner, not a plausible observation
 * through other geometry. Only these names enter the manifest. */
export const roles = [
  "group",
  "post",
  "base",
  "beam",
  "brace",
  "cap",
  "finial",
  "sill",
  "mullion",
  "pane",
  "rafter",
  "ridge",
  "gutter",
  "hinge",
  "door",
  "handle",
  "strap",
  "core",
  "flake",
  "fibre",
  "tie",
  "binding",
  "band",
  "rail",
  "lip",
  "floor",
  "wall",
  "skid",
  "coupler",
  "water",
  "float",
  "inlet",
  "valve",
  "plug",
  "pole",
  "saddle",
  "stripe",
  "marker",
  "slat",
  "batten",
  "wire",
  "stud",
  "block",
  "coping",
  "drum",
  "axle",
  "crank",
  "rope",
  "stave",
  "bail",
  "roof",
  "tile",
  "foot",
  "grip",
  "tire",
  "rim",
  "hub",
  "spoke",
  "rung",
  "head",
  "blade",
  "vane",
  "link",
  "pump",
  "spout",
  "bolt",
  "boss",
] as const;
/** Stable semantic hierarchy. Parent and sibling addresses are chosen by
 * each builder; the ordinal here is local to a physical role, not draw order. */
type Address = readonly [assembly: string, role: (typeof roles)[number], ordinal: string | number];
const origin: V = [0, 0, 0];
/** @param position - Asset-space contact. Groups and ports inherit pack axes. */
const pose = (position: V = origin): LocalPose => ({ position, rotation: [0, 0, 0, 1] });

/** Disposable, per-request construction. Numeric plans are replayed at build
 * time; saving never depends on the driver's tessellation or frame counter. */
export class Yard {
  private readonly items: Piece[] = [];
  private readonly parts: AssetPart[] = [];
  private readonly groups = new Set<LocalId>();
  private readonly feet = new Map<string, V>();
  private readonly sockets = new Map<string, V>();
  private readonly root = local("stock");
  /** @param id - Exact catalog type. */
  constructor(id: string) {
    this.parts.push({ id: this.root, type: key("kind." + id), pose: pose() });
  }
  /** @param name - Contact. @param p - Point bearing on a level support plane. */
  foot(name: string, p: V) {
    if (this.feet.has(name) || p[1] !== 0) throw RangeError("Bad bearing " + name);
    this.feet.set(name, p);
  }
  /** @param name - Reference datum. @param p - Point in asset space.
   * Datums alone never claim that a mechanism moves or carries a live load. */
  datum(name: string, p: V) {
    if (this.sockets.has(name)) throw RangeError("Duplicate datum " + name);
    this.sockets.set(name, p);
  }
  /** @param address - Parent, part role and local feature.
   * @param stock - Finish key. @param a - Centre at first cut. @param b - Second.
   * @param width - Full width. @param depth - Full thickness.
   * @param o - Orientation, taper, solidity and display overrides. */
  beam(address: Address, stock: Stock, a: V, b: V, width: number, depth = width, o: Profile = {}) {
    const [group, role] = address,
      id = local(address.join(".")),
      parent = local("group." + group);
    if (!this.groups.has(parent)) {
      this.parts.push({ id: parent, parent: this.root, type: key("part.group"), pose: pose() });
      this.groups.add(parent);
    }
    const m = piece(id, stock, a, b, width, depth, o);
    this.items.push(m);
    this.parts.push({ id, type: key("part." + role), pose: m.pose, parent });
  }
  /** @param id - Address. @param s - Finish. @param c - Centre.
   * @param dims - XYZ extents in metres. @param o - Optional profile. */
  box(id: Address, s: Stock, c: V, dims: V, o: Profile = {}) {
    this.beam(id, s, plus(c, Y, -dims[1] / 2), plus(c, Y, dims[1] / 2), dims[0], dims[2], o);
  }
  /** @param id - Address. @param s - Finish. @param a - First cut.
   * @param b - Last cut. @param diameter - Full diameter. @param o - Profile. */
  rod(id: Address, s: Stock, a: V, b: V, diameter: number, o: Profile = {}) {
    this.beam(id, s, a, b, diameter, diameter, { ...o, round: true });
  }
  /** @param kg - Nominal static mass for planning, not a load certification.
   * @returns Full construction without any LOD mesh allocation. */
  describe(kg: number): AssetConstruction {
    if (!this.feet.size || !this.sockets.size || !this.items.length)
      throw Error("Unanchored stock");
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const slots: SurfaceSlot[] = [],
      colliders: ColliderRecipe[] = [];
    for (const m of this.items) {
      const { stock, id, size } = m;
      // Project each local half-axis onto each world dimension BEFORE summing.
      // The physical proxy itself stays oriented: diagonal poles do not fill
      // an entire greenhouse bay, spoke opening or lattice rectangle.
      for (const i of [0, 1, 2] as const) {
        const d =
          (Math.abs(m.x[i] * size[0]) + Math.abs(m.y[i] * size[1]) + Math.abs(m.z[i] * size[2])) /
          2;
        min[i] = Math.min(min[i], m.pose.position[i] - d);
        max[i] = Math.max(max[i], m.pose.position[i] + d);
      }
      const t = transmission(stock);
      slots.push({
        id,
        part: id,
        substance: key("substance." + substances[stock]),
        appearance: key("finish." + stock),
        optical: t > 0 ? { kind: "transmissive", transmittance: t } : { kind: "opaque" },
      });
      if (m.solid)
        colliders.push({
          id,
          part: id,
          pose: pose(),
          response: "solid",
          shape: { kind: "box", size },
        });
    }
    const supports = Array.from(this.feet, ([address, p]) => ({
      id: local("foot." + address),
      part: this.root,
      contract: key("bearing"),
      pose: pose(p),
      required: true,
      tolerance: 0.002,
      version: 1,
      mode: "requiresSupport" as const,
      loadNewtons: (kg * 9.81) / this.feet.size,
    }));
    const attachments = Array.from(this.sockets, ([address, p]) => ({
      id: local("socket." + address),
      part: this.root,
      contract: key("datum"),
      pose: pose(p),
      required: false,
      tolerance: 0.002,
      version: 1,
    }));
    const ports = [...supports, ...attachments].map((p) => p.id);
    // Coarse omissions need not have a paired vertex. A conservative diagonal
    // remains true even for an isolated trim endpoint or an angled component.
    const diagonal = Math.hypot(...plus(max, min, -1));
    const lods = ([0, 1, 2] as const).map((level) => {
      const exactParts: LocalId[] = [];
      let maxTriangles = 0,
        maxBytes = 0;
      for (const item of this.items)
        if (item.last >= level) {
          const n = sectors(item, level);
          exactParts.push(item.id);
          maxTriangles += 4 * n;
          // Four side vertices plus two cap vertices per sector and two cap
          // centres, 6 float32 attributes, worst case 3 uint32s per triangle.
          maxBytes += (6 * n + 2) * 24 + 4 * n * 12;
        }
      return {
        level,
        ports,
        exactParts,
        maxTriangles,
        maxBytes,
        deviation: level === 0 ? 0 : diagonal,
      };
    });
    return {
      schemaVersion: 1,
      body: { kind: "static" },
      accuracy: "conservative",
      bounds: { min, max },
      parts: this.parts,
      slots,
      colliders,
      supports,
      attachments,
      lods,
      fracture: { kind: "none", reason: key("static-display") },
    };
  }
  /** @param level - Requested level only. @param signal - Host cancellation. */
  emit(level: Detail, signal: AbortSignal) {
    const draws = new Map<Stock, Draw>();
    for (const item of this.items)
      if (item.last >= level) {
        signal.throwIfAborted();
        let draw = draws.get(item.stock);
        if (!draw) {
          draw = new Draw();
          draws.set(item.stock, draw);
        }
        draw.add(item, level);
      }
    return Array.from(draws, ([stock, draw]) => draw.finish(stock));
  }
}
