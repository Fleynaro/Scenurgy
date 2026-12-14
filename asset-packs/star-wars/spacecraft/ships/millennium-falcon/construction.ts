import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { metres } from "../cruiser/mesh";
import { dishTop } from "./dish";
import { centre, rim, deck } from "./profile";
import type { FalconParameters } from "./parameters";
import { parts, slots } from "./materials";
import type { Part } from "./materials";

/** Each triangle needs at most three unique vertices and three short indices. */
export const limits = [
  { maxTriangles: 46000, maxBytes: 3588000, deviation: 0 },
  { maxTriangles: 14500, maxBytes: 1131000, deviation: 8 },
  { maxTriangles: 4700, maxBytes: 366600, deviation: 18 },
] as const;
const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Resolved hull. @returns Compound proxy with separate fork contacts.
 * The cargo gap must stay navigable even when plating is simplified at distance.
 */
function contacts(p: FalconParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: Part, point: Vec3, size: Vec3) => {
    result.push({
      id: id(part + "." + String(result.length)),
      part: id(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, size) },
      pose: { position: metres(p, point), rotation: origin.rotation },
    });
  };
  for (let i = -6; i < 6; i++) {
    const dz = ((i + 0.5) * rim) / 6;
    const half = Math.min(355, Math.sqrt(rim * rim - dz * dz));
    box("hull", [0, 0, centre + dz], [half * 2, 44, rim / 6]);
    const r = Math.max(90, Math.abs(dz));
    box("hull", [0, 0, centre + dz], [half * 1.25, deck(r) * 1.85, rim / 6]);
  }
  box("hull", [0, 0, centre], [154, 180, 154]);
  box("hull", [0, 0, 150], [94, 105, 360]);
  for (const s of [-1, 1]) {
    box("docks", [226 * s, 0, centre], [282, 90, 72]);
    for (let i = 0; i < 6; i++) {
      const width = 148 - i * 19;
      box(
        s === 1 ? "portMandible" : "starboardMandible",
        [s * (45 + width / 2), 0, 225 + i * 50],
        [width, 36, 50],
      );
    }
  }
  for (let i = 0; i < 4; i++) box("cockpit", [-165 - i * 49, 11, -6 + i * 32], [98, 76, 80]);
  box("cockpit", [-327, 12, 168], [85, 81, 162]);
  const h = dishTop(p);
  box("dish", [160, (h + 40) / 2, 87], [88, h - 40, 58]);
  box("engines", [0, 0, -478], [189, 31, 44]);
  return result;
}

/** @param p - Resolved dimensions and appearance. @returns Stable assembly, dock and metric contracts. */
export function construction(p: FalconParameters): AssetConstruction {
  const names = Object.keys(parts) as Part[];
  const attachments = [-1, 1].map((s) => ({
    id: id(s < 0 ? "starboardDock" : "portDock"),
    part: id("docks"),
    contract: starKey("lateralDock"),
    version: 1,
    pose: {
      position: metres(p, [367 * s, 0, centre]),
      rotation: [0, s * Math.SQRT1_2, 0, Math.SQRT1_2] as const,
    },
    required: true,
    tolerance: 0.001,
  }));
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-374, -99, -500]),
      max: metres(p, [367, Math.max(99, dishTop(p)), 500]),
    },
    parts: names.map((name) => ({
      id: id(name),
      type: starKey(parts[name]),
      pose: origin,
      ...(name === "hull" ? {} : { parent: id("hull") }),
    })),
    slots: slots(p),
    attachments,
    supports: [],
    colliders: contacts(p),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      exactParts: names.map(id),
      ports: attachments.map((a) => a.id),
      deviation: ((limit.deviation * p.length) / 1000) * Math.max(1, p.beam / 100),
    })),
  };
}
