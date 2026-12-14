import {
  rotateVector,
  type AssetConstruction,
  type GalleryGeometryQuality as Tier,
  type AssetPart,
  type AttachmentPort,
  type ColliderRecipe,
  type LocalPose,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { local, stock, symbol, type Stock } from "./controls";
import { draw, measure, type Level, type Section } from "./section";

/** Stable component vocabulary. Distinct fittings of the same role never share
 * addresses even when the renderer batches them into one draw. */
export const roles = [
  "assembly",
  "frame",
  "bar",
  "rib",
  "bolt",
  "pin",
  "disk",
  "rim",
  "lug",
  "seal",
  "badge",
  "stud",
  "mast",
  "beam",
  "brace",
  "insulator",
  "crown",
  "sleeve",
  "base",
  "foot",
  "band",
  "skirt",
  "case",
  "door",
  "hinge",
  "handle",
  "panel",
  "louver",
  "lamp",
  "visor",
  "plate",
  "sill",
  "barrel",
  "branch",
  "collar",
  "nut",
  "cap",
  "socket",
  "flange",
  "duct",
  "strap",
  "bell",
  "column",
  "bowl",
  "tap",
  "spout",
  "outlet",
  "grille",
  "blade",
  "hub",
  "guard",
  "coil",
  "rail",
  "fin",
  "loop",
  "arm",
] as const;
type Role = (typeof roles)[number];
export type V = Vec3;
export type Rotation = LocalPose["rotation"];
const identity: Rotation = [0, 0, 0, 1];
/** @param angle - Radians, positive rotates +Y to +Z. */
export const pitch = (angle: number): Rotation => [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)];
/** @param angle - Radians from +X toward +Z (negative right-handed yaw). */
export const yaw = (angle: number): Rotation => [0, -Math.sin(angle / 2), 0, Math.cos(angle / 2)];
/** @param angle - Radians from +X toward +Y. */
export const roll = (angle: number): Rotation => [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)];
/** @param i - Stable item index. @param count - Number of equally spaced items.
 * @returns A normalized centre in (-0.5,0.5), including the one-item case. */
export const across = (i: number, count: number) => (i + 0.5) / count - 0.5;
/** @param i - Index. @param count - Nonzero repetitions. @returns Radians. */
export const phase = (i: number, count: number) => (2 * Math.PI * i) / count;
/** @param y - Height on the standing axis in metres. */
export const up = (y: number): V => [0, y, 0];

/** Per-leaf refinements. Rendering decisions do not change the contact set. */
interface Detail {
  /** Default is vertical. */ readonly turn?: Rotation;
  /** End/start diameter ratio. */ readonly taper?: number;
  /** Inner/outer diameter ratio, no cap when positive. */ readonly bore?: number;
  /** Default is round for turned parts. */ readonly shape?: Section["shape"];
  /** Last visible LOD. */ readonly through?: Level;
  /** Solid structural proxy, not an optical aperture. */ readonly solid?: boolean;
}
interface Leaf extends Section {
  /** Product subassembly. */ readonly group: string;
  /** Recognizable role. */ readonly role: Role;
  /** Physical finish channel. */ readonly stock: Stock;
  /** Last retained geometry. */ readonly through: Level;
  /** Coarse physical contact. */ readonly solid: boolean;
}
/** @param leaf - Physical stock instance. @returns Full local extents; the
 * wider end of a cone bounds both the reference and the cheaper samples. */
function size(leaf: Leaf): V {
  const k = Math.max(1, leaf.taper);
  return [leaf.size[0] * k, leaf.size[1], leaf.size[2] * k];
}
/** @param leaf - Local stock record. @returns World-axis half-extent of the
 * rotated contact proxy; projecting three axes avoids a vertex walk at prepare. */
function envelope(leaf: Leaf): V {
  const [x, y, z] = size(leaf);
  const q = leaf.pose.rotation,
    a = rotateVector([x, 0, 0], q),
    b = rotateVector([0, y, 0], q),
    c = rotateVector([0, 0, z], q);
  const axis = (i: 0 | 1 | 2) => (Math.abs(a[i]) + Math.abs(b[i]) + Math.abs(c[i])) / 2;
  return [axis(0), axis(1), axis(2)];
}
const origin: LocalPose = { position: up(0), rotation: identity };
/** One preparation, no global caches. Descriptors cost O(members); only a
 * requested build creates Float32 streams, directly in final draw buffers. */
export class Fixture {
  private readonly leaves: Leaf[] = [];
  private readonly contacts: AttachmentPort[] = [];
  private readonly anchors: AttachmentPort[] = [];
  /** @param id - Stable support suffix. @param position - Actual contact in metres. */
  foot(id: string, position: V = up(0)) {
    this.contacts.push(this.port(id, position, identity, true));
  }
  /** @param id - Reference suffix. @param position - Centre in asset metres.
   * @param rotation - Local +Y of an axial port points outward. */
  datum(id: string, position: V, rotation: Rotation = identity) {
    this.anchors.push(this.port(id, position, rotation, false));
  }
  /** @param id - Contract occurrence. @param position - Asset metres.
   * @param rotation - Local basis. @param support - Required bearing, not marker. */
  private port(id: string, position: V, rotation: Rotation, support: boolean): AttachmentPort {
    const term = support ? "ground" : "datum";
    return {
      id: local(term + "." + id),
      part: local("fixture"),
      contract: symbol(term),
      version: 1,
      required: support,
      tolerance: 0.002,
      pose: { position, rotation },
    };
  }
  /** @param group - Parent. @param role - Recognizable component.
   * @param name - Identity within role. @param material - Substrate/appearance.
   * @param position - Midpoint. @param dimensions - Local XYZ full spans.
   * @param detail - Optional stock, orientation, aperture and visibility. */
  piece(
    group: string,
    role: Role,
    name: string | number,
    material: Stock,
    position: V,
    dimensions: V,
    detail: Detail = {},
  ) {
    const id = local(group + "." + role + "." + String(name)),
      taper = detail.taper ?? 1,
      bore = detail.bore ?? 0,
      through = detail.through ?? 2;
    if (
      !dimensions.every((v) => v > 0 && Number.isFinite(v)) ||
      !(taper > 0 && bore >= 0 && bore < Math.min(1, taper))
    )
      throw RangeError("Invalid utility section: " + id);
    this.leaves.push({
      id,
      group,
      role,
      stock: material,
      pose: { position, rotation: detail.turn ?? identity },
      size: dimensions,
      shape: detail.shape ?? "box",
      taper,
      bore,
      through,
      solid: detail.solid ?? through === 2,
    });
  }
  /** @param group - Parent. @param role - Physical role. @param name - Instance.
   * @param material - Finish. @param position - Midpoint. @param radius - Base radius.
   * @param length - Full axial span. @param detail - Axis, profile and fidelity. */
  turned(
    group: string,
    role: Role,
    name: string | number,
    material: Stock,
    position: V,
    radius: number,
    length: number,
    detail: Detail = {},
  ) {
    this.piece(group, role, name, material, position, [2 * radius, length, 2 * radius], {
      shape: "round",
      ...detail,
    });
  }
  /** Choose a whole profile before allocation. A large array of rotors or
   * porcelain skirts can exceed the single-fixture inspection allowance.
   * Do not clip a member or the last few surface ranges to make it fit.
   * @param requested - Preferred close-up budget, not a design parameter. */
  inspectionTier(requested: Tier): Tier {
    if (requested === "eco" || requested === "standard") return requested;
    for (const tier of ["ultra", "high"] as const) {
      if (requested === "high" && tier === "ultra") continue;
      let triangles = 0;
      for (const leaf of this.leaves) {
        triangles += measure(leaf, 0, tier).triangles;
        if (triangles > 50000) break;
      }
      if (triangles <= 50000) return tier;
    }
    return "standard";
  }

  /** @param kind - Installed fixture key. @param mass - Nominal in-game
   * support estimate, not an engineering load rating.
   * @param inspect - Reserve the same checked Gallery lease for all near tiers.
   * @returns Sealed input
   * for SDK validation, including one local OBB per selected physical member. */
  describe(kind: string, mass: number, inspect = false): AssetConstruction {
    if (!this.contacts.length || !this.anchors.length || !this.leaves.length)
      throw Error("Incomplete fixture");
    const root = local("fixture"),
      assemblies = new Set<LocalId>();
    const parts: AssetPart[] = [{ id: root, type: symbol("kind." + kind), pose: origin }];
    const slots: SurfaceSlot[] = [],
      colliders: ColliderRecipe[] = [];
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const node of this.leaves) {
      const parent = local("group." + node.group),
        id = node.id;
      if (!assemblies.has(parent)) {
        assemblies.add(parent);
        parts.push({ id: parent, parent: root, type: symbol("part.assembly"), pose: origin });
      }
      parts.push({ id, parent, type: symbol("part." + node.role), pose: node.pose });
      slots.push({
        id,
        part: id,
        substance: symbol("substance." + stock[node.stock]),
        appearance: symbol("finish." + node.stock),
        optical: { kind: "opaque" },
      });
      if (node.solid)
        colliders.push({
          id,
          part: id,
          response: "solid",
          shape: { kind: "box", size: size(node) },
          pose: origin,
        });
      const e = envelope(node);
      for (const i of [0, 1, 2] as const) {
        min[i] = Math.min(min[i], node.pose.position[i] - e[i]);
        max[i] = Math.max(max[i], node.pose.position[i] + e[i]);
      }
    }
    // Omitted ornament may lack any nearby sample in its own role. The full
    // enclosing diagonal bounds deviation without pretending sub-mm fidelity.
    const diagonal = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const supports = this.contacts.map((p) => ({
      ...p,
      mode: "requiresSupport" as const,
      loadNewtons: (mass * 9.81) / this.contacts.length,
    }));
    const ports = [...this.contacts, ...this.anchors].map((p) => p.id);
    const lods = ([0, 1, 2] as const).map((level) => {
      let maxTriangles = 0,
        maxBytes = 0;
      // Only the isolated inspector may reserve headroom. The installed
      // provider and native World keep their exact original signed lease.
      const tier = inspect && level === 0 ? this.inspectionTier("ultra") : "standard";
      const exactParts: LocalId[] = [];
      for (const leaf of this.leaves)
        if (leaf.through >= level) {
          const cost = measure(leaf, level, tier);
          exactParts.push(leaf.id);
          maxTriangles += cost.triangles;
          // 6 Float32 values per XYZ+normal, plus at most three Uint32 indices.
          maxBytes += cost.vertices * 24 + cost.triangles * 12;
        }
      return {
        level,
        maxTriangles,
        maxBytes,
        exactParts,
        ports,
        deviation: level === 0 ? 0 : diagonal,
      };
    });
    return {
      schemaVersion: 1,
      accuracy: "conservative",
      bounds: { min, max },
      body: { kind: "static" },
      fracture: { kind: "none", reason: symbol("static-shell") },
      parts,
      slots,
      colliders,
      attachments: this.anchors,
      supports,
      lods,
    };
  }
  /** @param level - Only requested representation. @param signal - Job fence.
   * @param tier - Admitted close-up detail, never inferred from the material.
   * @returns Ordered transferable batches with stable per-component ranges. */
  materialize(level: Level, signal: AbortSignal, tier: Tier = "standard") {
    const grouped = new Map<Stock, Leaf[]>();
    for (const row of this.leaves)
      if (row.through >= level) {
        const list = grouped.get(row.stock) ?? [];
        list.push(row);
        grouped.set(row.stock, list);
      }
    return Array.from(grouped, ([finish, rows]) => draw(finish, rows, level, signal, tier));
  }
}
