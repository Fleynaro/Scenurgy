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
import { decodeApartment } from "./parameters";
import { survey } from "./survey";
import { variationKey } from "./variation";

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
    cutaway > 100
  )
    throw Error("Invalid apartment preview");
  const p = decodeApartment(pins),
    variation = await variationKey(parseWorldSeed(seed), "buildings:apartments");
  const cut = !p.unfinished && p.interior && !level ? Math.min(p.floors, cutaway) : 0;
  const { d, entries } = survey(p, variation, level, cut, undefined, undefined, true);
  const finishes = palette(p),
    owners = new Map(d.shapes.map((s) => [slot(s), s]));
  const aperture = apertures(
    d,
    destructible || (level === 0 && p.interior) || p.glassOpacity < 0.5,
    "residential",
  );
  const detail = inspectJoinery(d, quality);
  const meshes = detail.batches.map((batch): GalleryMesh => {
    const surfaces = batch.surfaces.map((range) => {
      const s = owners.get(range.slot);
      if (!s) throw Error("Unbound apartment surface");
      return {
        ...range,
        part: s.id,
        ...aperture(s),
      };
    });
    const first = surfaces[0],
      role = first && owners.get(first.slot)?.finish;
    if (!role) throw Error("Empty apartment batch");
    const material = houses.paint(role),
      appearance = finishes[material];
    if (!appearance) throw Error("Missing architectural finish");
    const { rgb, ...settings } = appearance;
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
      Provider: "buildings:apartments",
      LOD: level,
      Storeys: p.floors,
      Sections: p.unfinished ? count("ResidentialSection") : entries.length,
      Apartments: count("ApartmentUnit"),
      Rooms: count("Room"),
      "Stair treads": d.shapes.filter((s) => s.type === "StairTread").length,
      "Lift landings": count("ElevatorShaft"),
      Section: p.unfinished ? "Structural shell" : cut || "Whole building",
      "Visible parts": new Set(d.shapes.map((s) => s.id)).size,
    },
  });
}

/** @param pins - Admitted family controls without gallery presentation fields.
 * @param seed - Resolved variation seed. @param tier - Resident distance tier.
 * @returns Open passages and measured interior stock in native coordinates. */
export async function walkable(pins: unknown, seed: number, tier: number) {
  const p = decodeApartment(pins);
  const variation = await variationKey(parseWorldSeed(seed), "buildings:apartments");
  const { d, entries } = survey(p, variation, 0);
  return residentStock(d, palette(p), substances(p), tier, entries[0]);
}
