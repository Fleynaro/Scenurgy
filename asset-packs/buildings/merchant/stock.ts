import type { GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import { buildingDamage } from "../fracture";
import { Draft, type Finish } from "../houses/draft";
import { mesh, slot } from "../houses/mesh";
import { houses } from "../houses/symbols";
import { frame } from "./frame";
import { roof } from "./roof";
import { storefront } from "./frontage";
import { tradeCounter } from "./counter";
import type { TradeProfile } from "./profile";

/** @param p - Pigments, not lighting; the material service owns physical
 * grain and screen resolution. @returns One shared PBR swatch per substance.
 * The sRGB alternatives are artist reference values, not light probes. */
function palette(p: TradeProfile) {
  /** @param rgb - Packed sRGB swatch. @param roughness - Microsurface response.
   * @param stock - Optional metre-scale renderer binding. @param metallic - Conductor mix.
   * @returns Opaque swatch. The roomless panes have real leading instead of office images. */
  const dye = (rgb: number, roughness: number, stock?: GalleryStock, metallic = 0) => ({
    color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255] as const,
    roughness,
    metallic,
    ...(stock ? { stock } : {}),
    weathering: p.wear * 0.56,
  });
  return {
    stone: dye(p.stoneColour, 0.91, "ashlar"),
    mortar: dye(0xcdbfa7, 0.93, "stone"),
    plaster: dye(p.wallColour, 0.89, "plaster"),
    beam: dye(p.beamColour, 0.78, "timber"),
    wood: dye(p.woodColour, 0.68, "upright"),
    trim: dye(0xbb9a62, 0.62, "timber"),
    roof: dye(p.roofColour, 0.82, "clay"),
    tile: dye(0xad6644, 0.72, "ceramic"),
    glass: {
      ...dye(0x35464c, 0.27, "glass"),
      clearFinish: 0.24,
      ...(p.interior && { opacity: 0.41 }),
    },
    metal: dye(0x3d3a36, 0.52, "metal", 0.74),
    dark: dye(0x352e2c, 0.88, "stone"),
    brick: dye(0xa64f38, 0.72, "ceramic"),
    worn: dye(0x7b8837, 0.74),
    light: dye(0xe6b55c, 0.82),
    wall: dye(0xefe3bf, 0.9),
    accent: dye(p.canvasColour, 0.86),
  } satisfies Partial<Record<Finish, unknown>>;
}

/** Separate visual roles and physical stock. Cloth is refined to folded
 * bundles in the optional damage recipe, not treated as a load-bearing beam. */
const substrates: Record<Finish, string> = {
  stone: "stone",
  mortar: "stone",
  plaster: "plaster",
  beam: "wood",
  wood: "wood",
  trim: "wood",
  roof: "ceramic",
  tile: "ceramic",
  glass: "glass",
  metal: "metal",
  dark: "stone",
  brick: "ceramic",
  wall: "wood",
  worn: "wood",
  light: "wood",
  accent: "wood",
  panel: "wood",
  floor: "wood",
  rail: "metal",
};

/** @param d - Native survey. @param p - Editable colour schedule.
 * @returns Batches with original pick ranges, rather than a single whole
 * facade owner. Arithmetic is the existing house stock compiler's job. */
function publish(d: Draft, p: TradeProfile): GalleryMesh[] {
  const colours = palette(p);
  const owners = new Map(d.shapes.map((s) => [slot(s), s]));
  return mesh(d).map((batch) => {
    const surfaces = batch.surfaces.map((range) => {
      const part = owners.get(range.slot);
      if (!part) throw Error("Lost merchant surface " + range.slot);
      // No textile or produce symbols are in the pinned Buildings vocabulary.
      // Omit those optional symbols rather than calling a linen bolt timber.
      const soft = ["Canopy", "Valance", "Bolt", "Fruit", "Loaf", "Goods"].includes(part.type);
      return {
        ...range,
        part: part.id,
        ...(p.interior && { partType: houses.key(part.type) }),
        ...(soft
          ? {}
          : {
              substance: houses.key(part.type === "Vessel" ? "ceramic" : substrates[part.finish]),
            }),
      };
    });
    const first = surfaces[0];
    if (!first || !Object.hasOwn(colours, batch.id)) throw Error("Missing merchant pigment");
    const role = batch.id as keyof typeof colours;
    return {
      ...colours[role],
      material: houses.paint(role),
      part: surfaces.length === 1 ? first.part : role,
      surfaces,
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
    };
  });
}

/** One optionally occupied frontage or independent counter. No planner or camera state. */
export class MerchantStock {
  /** @param p - Admitted profile with all dimensions in metres. */
  constructor(readonly p: TradeProfile) {}
  /** @param lod - Required tier only. @param damage - Optional local fracture preview.
   * @returns Detached, transferable stock; no durable World registration. */
  build(lod: 0 | 1 | 2, damage = false): GalleryModel {
    const p = this.p,
      d = new Draft(lod);
    if (p.kind !== "market-stall") {
      storefront(d, p);
      roof(d, p, frame(d, p));
    }
    tradeCounter(d, p);
    const meshes = publish(d, p);
    if (!damage) return { meshes };
    const result = buildingDamage(d, substrates, p.storeyHeight, meshes);
    const soft = new Set(
      d.shapes
        .filter((s) => ["Canopy", "Valance", "Bolt", "Fruit", "Loaf", "Goods"].includes(s.type))
        .map((s) => s.id),
    );
    const pottery = new Set(d.shapes.filter((s) => s.type === "Vessel").map((s) => s.id));
    const components = result.fracture.components.map((c) =>
      pottery.has(c.part)
        ? {
            ...c,
            coreKind: "masonry" as const,
            thickness: 0.012,
            breakaway: true,
            toughness: 0.11,
            structure: "trim" as const,
          }
        : soft.has(c.part)
          ? {
              ...c,
              coreKind: "bundles" as const,
              thickness: Math.min(0.012, c.thickness),
              breakaway: true,
              toughness: 0.12,
              structure: "trim" as const,
            }
          : c,
    );
    return {
      meshes: result.meshes,
      fracture: {
        scale: result.fracture.scale,
        ...(p.kind !== "market-stall" ? { body: "anchored" as const } : {}),
        components,
      },
    };
  }
}

/** @param p - Admitted lease. @param lod - Native detail budget.
 * @returns Static exterior without transient inspection metadata. */
export function tradeBuilding(p: TradeProfile, lod: 0 | 1 | 2) {
  return new MerchantStock(p).build(lod);
}
