import { apertures } from "../surface";
import type {
  GalleryGeometryQuality,
  GalleryMesh,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { parseWorldSeed } from "@scenurgy/contracts";
import { variationKey } from "./builder";
import { houses, legacyHouses } from "./symbols";
import { survey } from "./construction";
import type { Draft, Shape } from "./draft";
import { palette, substances } from "./materials";
import { inspectJoinery } from "../inspection";
import { slot } from "./mesh";
import { publishBuildingMotion } from "./gallery-motion";
import { decodeHouse, type House } from "./parameters";

/** @param s - One physical part of the common survey.
 * @param p - House dimensions. @param storey - One-based section index.
 * @returns Whether the piece belongs below the lifted ceiling. This exploded inspection
 * removes whole elements, leaving wall heads and each tread closed. An external balcony
 * slab belongs to its own storey even when its centre is a few centimetres below it. */
function below(s: Shape, p: House, storey: number) {
  if (s.id.startsWith("roof.") || s.id.startsWith("buttress")) return false;
  const plane = p.plinth + storey * p.storeyHeight;
  // Lift the selected room headers with the ceiling to expose each doorway from above.
  if (
    s.id.startsWith("inside.f" + String(storey - 1) + ".") &&
    (s.type === "DoorLintel" || s.id.endsWith(".over"))
  )
    return false;
  // Lift the entire balcony with its lamps and apron, including stock below deck level.
  if (s.id.startsWith("balcony.")) return storey > 1;
  if (s.type === "FloorSlab" || s.type === "Ceiling") return s.center[1] < plane - 0.22;
  return s.center[1] < plane;
}

/** @param d - One local, possibly sectioned draft. @param p - Resolved materials.
 * @param destructible - Keep the actual pane throughout a damage inspection.
 * @param detail - Selected inspection batches, emitted after the storey cut.
 * @returns Draws with the exact ranges used by the runtime mesh, plus shader-only swatches.
 * The gallery has no physical residency or durable recipe. Avoid preparing the other two
 * levels or a detailed room inventory for a disposable distant preview. */
function display(
  d: Draft,
  p: House,
  destructible: boolean,
  detail: ReturnType<typeof inspectJoinery>,
): GalleryMesh[] {
  const finishes = palette(p);
  const owners = new Map(d.shapes.map((s) => [slot(s), s]));
  const aperture = apertures(d, destructible || (d.level === 0 && p.interior), "residential");
  return detail.batches.map((batch) => {
    const surfaces = batch.surfaces.map((range) => {
      const s = owners.get(range.slot);
      if (!s) throw Error("Unbound residential draw");
      return {
        ...range,
        part: s.id,
        ...aperture(s),
      };
    });
    const first = surfaces[0];
    const shape = first && owners.get(first.slot);
    if (!shape) throw Error("Empty residential draw");
    const material = houses.paint(shape.finish);
    const appearance = finishes[material];
    if (!appearance) throw Error("Unresolved house finish");
    const { rgb, ...settings } = appearance;
    return {
      ...settings,
      material,
      part: surfaces.length === 1 ? shape.id : shape.finish,
      surfaces,
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
    };
  });
}

/** @param values - Complete checked editor state.
 * @param destructible - Include stock only in an opted-in flight preview.
 * @param quality - Optional close-range stock profile. @returns A fresh, transferable model.
 * Camera sections are presentation only and cannot mutate the resident house recipe. */
export async function preview(
  values: GalleryValues,
  destructible = false,
  quality?: GalleryGeometryQuality,
): Promise<GalleryModel> {
  const { seed, lod, cutaway, ...params } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    typeof cutaway !== "number" ||
    !Number.isInteger(cutaway) ||
    cutaway < 0 ||
    cutaway > 8
  )
    throw Error("Invalid house preview");
  const p = decodeHouse(params);
  // The original inspection seed path is part of all sixteen saved designs.
  const variation = await variationKey(parseWorldSeed(seed), legacyHouses.provider);
  const d = survey(p, variation, level, true, true);
  const cut = !p.unfinished && p.interior && level === 0 ? Math.min(cutaway, p.floors) : 0;
  if (cut) {
    // Compact the local stock list in place. No partial physical construction is published.
    let end = 0;
    for (const s of d.shapes) if (below(s, p, cut)) d.shapes[end++] = s;
    d.shapes.length = end;
  }
  const rooms = Array.from(d.groups.values()).filter(
    (g) => g.type === "Room" && (!cut || g.position[1] < p.plinth + cut * p.storeyHeight),
  ).length;
  const detail = inspectJoinery(d, quality);
  const meshes = display(d, p, destructible, detail);
  return publishBuildingMotion(d, {
    ...(destructible
      ? (await import("../fracture")).buildingDamage(d, substances(p), p.storeyHeight, meshes)
      : { meshes }),
    facts: {
      ...detail.facts,
      Provider: houses.provider,
      LOD: level,
      Storeys: p.floors,
      Rooms: rooms,
      Section: p.unfinished ? "Structural shell" : cut || "Whole exterior",
      "Visible parts": new Set(d.shapes.map((s) => s.id)).size,
      "Stair treads": d.shapes.filter((s) => s.type === "StairTread").length,
    },
  });
}
