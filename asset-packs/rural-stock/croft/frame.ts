import { Crop } from "./crop";
import type { GalleryMesh, GalleryStock } from "@scenurgy/asset-sdk";
import { Draw, piece, plus, Y, type Detail, type V, type Profile } from "../workshop/stock";
import { key, local, type Stock } from "../workshop/settings";
import type { RuralProfile } from "./profile";

/** These are the albedos of different materials, not a shaded vertex palette.
 * No trees, masonry or roof folds are projected into the soil or wattle. */
function schedule(p: RuralProfile) {
  const swatch = (
    id: Stock,
    rgb: number,
    stock?: GalleryStock,
    substance?: "stone" | "timber" | "straw",
  ) => ({
    id,
    rgb,
    stock,
    substance,
  });
  return {
    sole: swatch("ashlar", 0x90836f, "ashlar", "stone"),
    rubble: swatch("stone", 0xb3a388, "stone", "stone"),
    lime: swatch("stone", p.wallColour, "plaster"),
    post: swatch("wood", p.frameColour, "upright", "timber"),
    rail: swatch("wood", 0x82583a, "timber", "timber"),
    willow: swatch("wood", 0xa0794d, "timber", "timber"),
    thatch: swatch("straw", p.strawColour, undefined, "straw"),
    straw: swatch("fibre", 0xc6a56c, undefined, "straw"),
    loam: swatch("stone", 0x75553c, "gravel"),
    path: swatch("stone", 0xb69971, "gravel"),
    leaf: swatch("fibre", p.warmth > 0.68 ? 0xa5a94e : 0x699342),
    stalk: swatch("straw", p.warmth > 0.58 ? 0xc3ab51 : 0x94aa55),
    husk: swatch("straw", 0xe0bd74, undefined, "straw"),
    snow: swatch("stone", 0xe6e7e6),
    shutter: swatch("wood", 0x413326, "upright", "timber"),
  };
}
type Finish = keyof ReturnType<typeof schedule>;
/** Reuse the rural pack's tapered, closed and section-addressable stock.
 * Unlike an adjustable machine, these are static exterior projections.
 * Mitred planks need square corners; round members retain the normal
 * radial LOD of the existing workshop. */
export class Frame {
  readonly palette;
  readonly batches = new Map<Finish, Draw>();
  readonly crops = new Map<Finish, Crop>();
  readonly ids = new Set<string>();
  constructor(
    readonly p: RuralProfile,
    readonly lod: Detail,
  ) {
    this.palette = schedule(p);
  }
  /** @param id - Semantic piece name local to the commission.
   * @param paint - Swatch, not baked light. @param a - First cut.
   * @param b - Last cut. @param w - Span. @param d - Depth.
   * @param o - Optional across axis, tip, or last visible LOD. */
  member(id: string, paint: Finish, a: V, b: V, w: number, d: number, o: Profile = {}) {
    if (this.lod > (o.last ?? 2)) return;
    if (this.ids.has(id)) throw Error("Duplicate rural member " + id);
    this.ids.add(id);
    const batch = this.batches.get(paint) ?? new Draw();
    this.batches.set(paint, batch);
    batch.add(piece(local(id), this.palette[paint].id, a, b, w, d, o), o.round ? this.lod : 2);
  }
  /** @param id - Surface address. @param paint - Stock tone.
   * @param c - Local centre. @param size - XYZ dimensions. @param o - Cuts. */
  box(id: string, paint: Finish, c: V, size: V, o: Profile = {}) {
    // Keep a short unseen skirt below the common farm datum. The planner
    // can admit ±5 cm of soil contour; gate piers cannot hang above it.
    const bury = this.p.kind === "croft" && c[1] - size[1] * 0.5 < 0.002 ? 0.066 : 0;
    this.member(
      id,
      paint,
      plus(c, Y, -size[1] / 2 - bury),
      plus(c, Y, size[1] / 2),
      size[0],
      size[2],
      o,
    );
  }
  /** @param id - Row address. @param paint - Crop family.
   * @param centre - Soil seam. @param size - Full sowing envelope. */
  sow(id: string, paint: "leaf" | "stalk" | "husk", centre: V, size: V) {
    const batch = this.crops.get(paint) ?? new Crop();
    this.crops.set(paint, batch);
    batch.sow(id, this.p.layoutSeed, centre, size, this.lod, this.p.detail);
  }
  /** @returns Detached batches, preserving the exact owner of each indexed range. */
  finish(): GalleryMesh[] {
    return [...this.batches, ...this.crops].map(([paint, draw]) => {
      const { id, rgb, stock, substance } = this.palette[paint];
      const { positions, normals, indices, surfaces } = draw.finish(id);
      const mix =
        this.p.snow * (paint === "path" ? 0.62 : paint === "thatch" || paint === "loam" ? 1 : 0);
      const frost = (shift: number) => (((rgb >>> shift) & 255) * (1 - mix) + 230 * mix) / 255;
      return {
        material: "croft." + paint,
        part: paint,
        color: [frost(16), frost(8), frost(0)] as const,
        roughness: paint === "snow" ? 0.98 : 0.89,
        weathering: this.p.wear,
        ...(stock ? { stock } : {}),
        ...(substance === "straw" ? { detail: { kind: "grain" as const, strength: 0.62 } } : {}),
        positions,
        normals,
        indices,
        surfaces: surfaces.map((r) => ({
          ...r,
          part: r.slot,
          ...(substance ? { substance: key("substance." + substance) } : {}),
        })),
      };
    });
  }
}
