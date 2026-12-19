import type { WindowUse } from "../houses/draft";
import { residentStock } from "../resident";
import { apertures } from "../surface";
import { publishBuildingMotion } from "../houses/gallery-motion";
import type {
  GalleryGeometryQuality,
  GalleryModel,
  GalleryValues,
  GalleryMesh,
} from "@scenurgy/asset-sdk";
import { parseWorldSeed } from "@scenurgy/contracts";
import { houses } from "../houses/symbols";
import { inspectJoinery } from "../inspection";
import { slot } from "../houses/mesh";
import { palette, substances } from "./materials";
import { decodeCommercial, type Commercial } from "./parameters";
import { survey } from "./survey";
import { variationKey } from "./variation";

// Purpose is a construction pin, never guessed from the gallery card.
// A new commercial use must declare which kind of space lies behind its glass.
const programs = {
  office: "office",
  bank: "office",
  mall: "retail",
  shop: "retail",
  hotel: "hotel",
  civic: "civic",
  museum: "civic",
  market: "retail",
  station: "civic",
  library: "civic",
  exhibition: "civic",
  theatre: "civic",
  laboratory: "service",
  sports: "civic",
  clinic: "civic",
  community: "civic",
} as const satisfies Record<Commercial["purpose"], WindowUse>;

/** @param values - Complete data from the gallery worker.
 * @param destructible - Include stock only in an opted-in flight preview.
 * @param quality - Optional close-range stock profile. @returns A single transferable
 * representation, with the same triangle ownership and swatches as the asset recipe.
 * An editor cut removes upper storeys before allocating buffers. */
export async function preview(
  values: GalleryValues,
  destructible = false,
  quality?: GalleryGeometryQuality,
): Promise<GalleryModel> {
  const { lod, seed, cutaway, ...pins } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    typeof cutaway !== "number" ||
    !Number.isInteger(cutaway) ||
    cutaway < 0 ||
    cutaway > 120
  )
    throw Error("Invalid commercial preview");
  const p = decodeCommercial(pins),
    variation = await variationKey(parseWorldSeed(seed), "buildings:commercial");
  const cut = p.interior && !level ? Math.min(p.floors, cutaway) : 0;
  const { d, entries } = survey(p, variation, level, cut, undefined, undefined, true);
  if (cut) {
    // A plan view looks directly down through lintels. Hide only the
    // transoms on the exposed storey of this preview so openings remain
    // readable. A real construction always has the complete header.
    const band = ".f" + String(cut - 1) + ".inside.";
    let count = 0;
    for (const shape of d.shapes) {
      if (
        shape.id.includes(band) &&
        (shape.type === "DoorLintel" || (shape.type === "Partition" && shape.id.endsWith(".above")))
      )
        continue;
      d.shapes[count++] = shape;
    }
    d.shapes.length = count;
  }
  const finishes = palette(p),
    owners = new Map(d.shapes.map((s) => [slot(s), s]));
  const aperture = apertures(
    d,
    destructible || (level === 0 && p.interior) || p.glassOpacity < 0.5,
    // Compact shells omit individual ShopWindow groups. Retain their authored
    // street-display use instead of changing occupancy when a tower gets taller.
    ({ center }) =>
      p.groundUse === "auto" && p.storefront > 0 && center[1] < p.storeyHeight
        ? "retail"
        : programs[p.purpose],
  );
  const detail = inspectJoinery(d, quality);
  const meshes = detail.batches.map((batch): GalleryMesh => {
    const surfaces = batch.surfaces.map((range) => {
      const s = owners.get(range.slot);
      if (!s) throw Error("Unbound commercial surface");
      return {
        ...range,
        part: s.id,
        ...aperture(s),
      };
    });
    const first = surfaces[0],
      role = first && owners.get(first.slot)?.finish;
    if (!role) throw Error("Empty commercial batch");
    const material = houses.paint(role),
      appearance = finishes[material];
    if (!appearance) throw Error("Missing architectural finish");
    // Suppress the glare from polished floors under an overhead work light.
    // This is a cutaway inspection override only. Normal views and physics
    // always retain the chosen floor finish and the original surface roles.
    const { rgb, ...settings } =
      cut && (role === "floor" || role === "stone")
        ? { ...appearance, rgb: 0x827b70, roughness: 0.93 }
        : appearance;
    return {
      ...settings,
      part: role,
      material,
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      surfaces,
    };
  });
  const groups = Array.from(d.groups.values());
  const count = (type: string) => groups.filter((g) => g.type === type).length;
  return publishBuildingMotion(d, {
    ...(destructible
      ? (await import("../fracture")).buildingDamage(d, substances(p), p.storeyHeight, meshes)
      : { meshes }),
    facts: {
      ...detail.facts,
      Provider: "buildings:commercial",
      LOD: level,
      Storeys: p.floors,
      Sections: entries.length,
      Use: p.purpose,
      Skybridges: count("Skybridge"),
      "Atrium levels": count("Atrium"),
      Rooms: count("Room"),
      "Stair treads": d.shapes.filter((s) => s.type === "StairTread").length,
      "Lift landings": count("ElevatorShaft"),
      Section: cut || "Whole building",
      "Visible parts": new Set(d.shapes.map((s) => s.id)).size,
    },
  });
}

/** @param pins - Admitted family controls without gallery presentation fields.
 * @param seed - Resolved variation seed. @param tier - Resident distance tier.
 * @returns Open passages and measured interior stock in native coordinates. */
export async function walkable(pins: unknown, seed: number, tier: number) {
  const p = decodeCommercial(pins);
  const variation = await variationKey(parseWorldSeed(seed), "buildings:commercial");
  const { d, entries } = survey(p, variation, 0);
  return residentStock(d, palette(p), substances(p), tier, entries[0]);
}
