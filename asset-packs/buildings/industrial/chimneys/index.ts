import type { GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";
import { smoothDrums } from "../lathe";
import { Draft } from "../../houses/draft";
import { industrialModel, mountIndustrial } from "../compound";
import { decodeIndustrial, type Industrial } from "../parameters";
import { decodeChimney, type ChimneyParameters } from "./parameters";
import { chimney, Flue, type IndustrialView, type Outlet } from "./stock";

export { decodeChimney, type ChimneyParameters };
export type { IndustrialView, Outlet };

/** @param p - Materials shared across compound and stack service hut.
 * @returns One native industrial hall without the legacy automatic service
 * row. This composition accounts for every tower, rack and platform itself. */
export function serviceHall(p: Omit<ChimneyParameters, "annex">): Industrial {
  return decodeIndustrial({
    purpose: "power",
    // Modern and historic brick halls both use metal roof trusses. This
    // keeps the timber-beam draw channel free for the asphalt surface.
    medieval: 0,
    vernacular: 0,
    roofStock: "metal",
    width: 16,
    depth: 18,
    floors: 1,
    storeyHeight: 5.5,
    stacks: 0,
    pipes: 0,
    tanks: 0,
    silos: 0,
    tower: "none",
    gateSystem: "folding",
    openGates: 0,
    gates: 1,
    roof: "flat",
    bayPitch: 5.6,
    canopy: 0.27,
    cladding: p.cladding,
    soviet: p.soviet,
    victorian: p.victorian,
    modern: p.modern,
    abandonment: p.abandonment,
    interior: p.interior,
    glazing: p.glazing,
    glassOpacity: p.glassOpacity,
    windowSystem: "grid",
    lighting: p.beacons,
    roofVents: 0.32,
  });
}

/** @param d - Final cold stock. @param p - Coating and visibility settings.
 * @param outlets - Descriptors emitted by installed stack and tower modules.
 * @param facts - Source-specific counts. @param damage - Include actual cut response.
 * @param quality - Independent device tier. @returns Static batches + local outlets.
 *
 * Plaster and tile are free draw channels for this restricted hall family:
 * neither is used by our metal roofs, service courtyards or gate leaves.
 * Red and white coats have the same concrete core, never luminous pigment. */
export function siteModel(
  d: Draft,
  p: Omit<ChimneyParameters, "annex">,
  outlets: readonly Outlet[],
  facts: GalleryModel["facts"],
  damage: boolean,
  quality: GalleryGeometryQuality,
): IndustrialView {
  const coat = (rgb: number) => ({
    substance: "concrete",
    appearance: {
      rgb,
      stock: "concrete" as const,
      roughness: 0.69 + p.abandonment * 0.22,
      weathering: 0.07 + 0.85 * p.abandonment,
      weatheringScale: 3,
    },
  });
  const model = industrialModel(
    d,
    serviceHall(p),
    damage,
    quality,
    { ...facts, Outlets: outlets.length },
    {
      plaster: coat(p.stackPale),
      tile: coat(p.stackColour),
      beam: {
        substance: "concrete",
        appearance: { rgb: 0x57595b, stock: "asphalt", roughness: 0.94, weathering: p.abandonment },
      },
    },
  );
  if (d.level < 2)
    smoothDrums(
      model,
      d,
      new Set(["Flue", "FlueLining", "ChimneyCrown", "InspectionRing", "TowerShell", "TowerRim"]),
    );
  return outlets.length ? { ...model, plumeOutlets: outlets } : model;
}

/** @param p - Decoded standalone stack. @param lod - 0 Near, 1 Mid, 2 Far.
 * @param damage - Optional material-specific fracture. @param quality - Geometry tier.
 * @returns Local geometry with origin on grade under the flue. The removable
 * utility hall stands alongside it, never across the opening or plinth. */
export function buildChimney(
  p: ChimneyParameters,
  lod: 0 | 1 | 2,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
): IndustrialView {
  const d = new Draft(lod, p.seed, true);
  const exits = chimney(new Flue(d, "stack", 0, 0, quality), p);
  if (p.annex)
    mountIndustrial(d, serviceHall(p), "annex", [p.stackRadius * 1.2 + 11, 0, 0], p.cutaway);
  return siteModel(
    d,
    p,
    exits,
    { Provider: "buildings:chimneys", Height: p.stackHeight, Annex: Number(p.annex) },
    damage,
    quality,
  );
}
