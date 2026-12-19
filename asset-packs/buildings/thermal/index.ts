import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft } from "../houses/draft";
import { mountIndustrial } from "../industrial/compound";
import { serviceHall, siteModel, type IndustrialView, type Outlet } from "../industrial/chimneys";
import { chimney, Flue } from "../industrial/chimneys/stock";
import { decodeIndustrial } from "../industrial/parameters";
import { thermalPlan, type Thermal, type ThermalChild } from "./parameters";
import { cooling } from "./cooling";
import { yard } from "./yard";
export {
  decodeThermal,
  thermalPins,
  thermalPlan,
  type Thermal,
  type ThermalChild,
} from "./parameters";

/** @param p - Station-wide material family. @param child - Actual site cell.
 * @returns Hall-local dimensions. Rotate the side stalls by a quarter-turn:
 * reserve room for eaves, bollards and canopies on the facade side rather
 * than scaling a finished model and distorting the door clearances. */
function hall(p: Thermal, child: ThermalChild) {
  const main = child.role === "powerhouse",
    office = child.role === "office";
  return decodeIndustrial({
    ...serviceHall(p),
    width: main ? p.hallSpan : child.depth - 4,
    depth: main ? p.hallDepth : child.width - 6,
    purpose: main ? "power" : office ? "laboratory" : "workshop",
    floors: main ? p.floors : office ? 2 : 1,
    storeyHeight: main ? p.pitch : office ? 4.5 : 6,
    windowSystem: office ? "strip" : "grid",
    gateHeight: office ? 2.7 : 4.2,
    glazing: office ? Math.max(0.4, p.glazing) : main ? p.glazing : p.glazing * 0.78,
    bayPitch: main ? 7 : 5,
    gates: main ? 2 : 1,
    roof: main ? p.roof : office ? "flat" : "gable",
    roofBays: main ? 4 : 1,
    pitch: main ? 0.28 : 0.2,
  });
}

/** @param p - Validated thermal pins. @param lod - Near 0, Mid 1, Far 2.
 * @param damage - Opt into the same mounted stock for fracture.
 * @param quality - Independent geometry tier for close-range inspection.
 * @returns A fully transferable site, no renderer objects or per-frame work.
 * Stable occurrence addresses choose height jitter. Changing a cooling bank
 * does not independently recolour the halls or reroll the chimney heights. */
export function buildThermal(
  p: Thermal,
  lod: 0 | 1 | 2,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
): IndustrialView {
  const plan = thermalPlan(p),
    d = new Draft(lod, p.seed, true),
    outlets: Outlet[] = [];
  yard(d, plan, p);
  for (const child of plan.children) {
    const { id, role, x, z, yaw } = child;
    if (role === "stack" || role === "tower") {
      const body = new Flue(d, id, x, z, quality);
      const factor = 1 - p.variation * 0.23 * d.random(id + ".height");
      outlets.push(
        ...(role === "stack"
          ? chimney(body, p, p.stackHeight * factor)
          : cooling(body, p, p.height * factor)),
      );
    } else mountIndustrial(d, hall(p, child), id, [x, 0, z], p.cutaway, yaw);
  }
  return siteModel(
    d,
    p,
    outlets,
    {
      Provider: "buildings:thermal",
      Halls: 1 + p.wings,
      Chimneys: p.stacks,
      Towers: p.towers,
      "Parcel width (m)": plan.width,
      "Parcel depth (m)": plan.depth,
    },
    damage,
    quality,
  );
}
