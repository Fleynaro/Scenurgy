import {
  galleryEmitterBanks,
  type GalleryGeometryQuality,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { paint, project } from "../architecture";
import { smooth } from "./turned";
import { decodeTvTower } from "./parameters";
import { surveyTvTower } from "./survey";
import { pigment, substances, towerPalette } from "./finishes";

/** @param values - Complete Models assignment. @param quality - Active geometry budget.
 * @returns A single culling pass, including exactly the opted-in fracture and
 * wiring for the surviving owners. No additional drawing when damage is off. */
export function preview(
  values: GalleryValues,
  quality: GalleryGeometryQuality = "standard",
): GalleryModel {
  const { seed, lod, destructible = false, ...pins } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999 ||
    typeof destructible !== "boolean"
  )
    throw Error("Invalid tower inspection");
  const p = decodeTvTower(pins);
  const { d, round } = surveyTvTower(p, seed, level, true, undefined, quality);
  const lamps = d.shapes.filter((s) => s.type === "ObstructionBeacon").map((s) => s.id);
  const model = project(
    d,
    substances(),
    towerPalette(p),
    p.height / p.stages,
    destructible,
    "service",
    {
      Provider: "russia:tv-tower",
      LOD: level,
      Legs: p.sides,
      Platforms: p.decks + 1,
      "Height (m)": Number(
        (
          p.height +
          p.slab +
          p.skirt +
          (p.pod ? p.pod * p.lantern + 0.32 : p.skirt ? 0.19 : 0) +
          p.antenna +
          (lamps.includes("mast.tip") ? 0.55 : 0)
        ).toFixed(2),
      ),
      Beacons: lamps.length,
      Windows: p.pod * p.bays,
    },
    pigment(d, p),
  );
  if (round.size) smooth(model.meshes, round);
  const emissionControls = galleryEmitterBanks({
    path: ["tower", "beacons"],
    label: "Warning lights",
    material: paint("light"),
    emission: p.output,
    parts: lamps,
  });
  const lit = emissionControls.length ? { ...model, emissionControls } : model;
  if (!model.fracture) return lit;
  // Only capped masonry and occupied lantern floors are continuous stock.
  // Never mark a bay, rail, platform gap, antenna socket or the lattice as
  // filled. Building damage already distinguishes cut steel, glass and pads.
  const closed = new Set<string>(),
    members = new Set<string>();
  for (const shape of d.shapes) {
    switch (shape.type) {
      case "Pier":
      case "Spandrel":
      case "ExteriorWall":
        closed.add(shape.id);
        break;
      case "MastSection":
        members.add(shape.id);
        break;
    }
  }
  const section = closed.size
    ? { pitch: 0.42, ...(closed.size > 1 ? { composite: true as const } : {}) }
    : undefined;
  return {
    ...lit,
    fracture: {
      ...model.fracture,
      ...(section ? { section } : {}),
      components: model.fracture.components.map((c) =>
        // Keep the antenna as steel stock independent of the shot colour
        // and of whether a masonry shaft was requested. It is not a leg.
        members.has(c.part)
          ? { ...c, structure: "carrier" as const }
          : closed.has(c.part)
            ? { ...c, solid: true }
            : c,
      ),
    },
  };
}
