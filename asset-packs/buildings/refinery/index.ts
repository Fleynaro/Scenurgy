import { smoothDrums } from "../industrial/lathe";
import type { GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";
import { Draft } from "../houses/draft";
import { decodeIndustrial } from "../industrial/parameters";
import { industrialModel, mountIndustrial } from "../industrial/compound";
import { refineryPlan, type Refinery, type RefineryChild } from "./parameters";
import { estate } from "./estate";
import { tank } from "./drums";
import { bridge, processCourt } from "./courts";

const turned = new Set([
  "TankShell",
  "TankRoof",
  "StiffeningRing",
  "TowerShell",
  "TowerHead",
  "SiloBarrel",
]);

export {
  decodeRefinery,
  refineryPlan,
  refineryPins,
  type Refinery,
  type RefineryChild,
} from "./parameters";

/** @param p - Compound finishes and hall controls.
 * @param lot - Width and depth include overhangs and approach space.
 * @returns Native single-storey hall. Programme-owned warehouses and
 * workshops keep actual Industrial doors, loft stock and surface IDs.
 * Suppress that builder's optional external services: the surveyed child
 * lot does not own a second rear yard. */
function hall(p: Refinery, lot: RefineryChild) {
  const primary = lot.role === "warehouse";
  return decodeIndustrial({
    purpose: lot.role,
    width: Math.min(96, Math.max(16, (lot.width - 4) * p.hallWidth * (primary ? 1 : 0.85))),
    depth: Math.min(82, lot.depth - 6),
    floors: 1,
    storeyHeight: primary ? p.hallHeight : Math.max(4.5, 0.81 * p.hallHeight),
    interior: p.interior,
    roof: primary ? p.roof : "gable",
    roofBays: 3,
    pitch: 0.19,
    overhang: 0.36,
    ornament: 0.2,
    ribs: 0.28,
    bayPitch: 7.5,
    mullions: 0.24,
    gates: p.gates,
    docks: 0,
    canopy: 0.48,
    glazing: p.glazing,
    glassOpacity: 0.73,
    escape: false,
    stacks: 0,
    pipes: 0,
    tower: "none",
    customColours: true,
    cladding: p.cladding,
    metalness: p.metalness,
    lighting: p.lighting,
    abandonment: p.wear,
    signalPower: 0,
    wallColour: p.wallColour,
    metalColour: p.metalColour,
    trimColour: p.trimColour,
    accentColour: p.accentColour,
    panelColour: p.panelColour,
    roofColour: p.roofColour,
    floorColour: 0x9c9a8e,
  });
}

/** @param p - Immutable decoded brief. @param lod - Near, Mid or Far.
 * @param damage - Opt into native mounted fracture stock.
 * @param quality - Joinery tier, independent of distance and materials.
 * @param cut - Optional near inspection cut through service halls only.
 * @returns One transferable model. Purely decorative refinery courts
 * do not inherit plume emitters from an unrelated power plant. */
export function buildRefinery(
  p: Refinery,
  lod: 0 | 1 | 2,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
  cut = 0,
): GalleryModel {
  const d = new Draft(lod, p.seed, true);
  const site = refineryPlan(p);
  estate(d, p, site);
  const first = site.children.find((c) => c.role === "warehouse");
  if (!first) throw Error("Missing refinery frontage");
  const palette = hall(p, first);
  for (const c of site.children) {
    switch (c.role) {
      case "warehouse":
      case "workshop":
        mountIndustrial(
          d,
          c === first ? palette : hall(p, c),
          c.id,
          [c.x, 0.011, c.z - 0.6],
          !lod && p.interior ? cut : 0,
        );
        break;
      case "process-row":
        processCourt(d, p, c, quality);
        break;
      case "yard-rack":
        d.group(c.id, "IndustrialHall", [c.x, 0, c.z], "yard");
        bridge(d, p, c, Math.min(p.rackWidth, c.depth - 1.2));
        break;
      case "tank":
        tank(d, p, c, quality);
        break;
    }
  }
  const model = industrialModel(
    d,
    palette,
    damage,
    quality,
    {
      Provider: "buildings:refinery",
      "Site width (m)": p.width,
      "Site depth (m)": p.depth,
      Halls: 2,
      "Process rows": p.processRows,
      "Pipe bridges": p.processRows + p.yardRacks,
      "Primary towers": p.columns * p.processRows,
      Tanks: p.tankRows * p.tankColumns,
      "Service lane (m)": p.lane,
      "Tank yard": p.storageSide,
    },
    {
      // Reserve an otherwise unused Industrial channel for the asphalt course.
      // The paving is anchored at grade, not painted onto the adjacent curbs.
      tile: {
        substance: "concrete",
        appearance: { rgb: 0x56595b, roughness: 0.92, stock: "asphalt", weathering: p.wear },
      },
    },
  );
  if (lod !== 2) smoothDrums(model, d, turned);
  return model;
}
