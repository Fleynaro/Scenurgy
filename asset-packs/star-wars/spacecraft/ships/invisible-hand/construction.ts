import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { parts } from "../cruiser/materials";
import type { Part } from "../cruiser/materials";
import { metres } from "../cruiser/mesh";
import { bay, frames, frame } from "./loft";
import { shutters } from "./hangar";
import type { HandParameters } from "./parameters";
import { slots } from "./materials";

/** Three unshared vertices and three short indices cost at most 78 bytes per triangle. */
export const limits = [
  { maxTriangles: 45000, maxBytes: 3510000, deviation: 0 },
  { maxTriangles: 14500, maxBytes: 1131000, deviation: 4 },
  { maxTriangles: 5400, maxBytes: 421200, deviation: 12 },
] as const;

const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Complete shape. @returns Kinematic stock with a transverse void.
 * The outer rind is approximate, but both shutter pairs use their exact travel.
 */
function contacts(p: HandParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: Part, centre: Vec3, size: Vec3) => {
    result.push({
      id: id(part + "." + String(result.length)),
      part: id(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, size) },
      pose: { position: metres(p, centre), rotation: origin.rotation },
    });
  };
  for (const [i, [z0]] of frames.entries()) {
    const next = frames[i + 1];
    if (!next) break;
    const dz = next[0] - z0,
      z = z0 + dz / 2;
    const [, w, t, b] = frame(z);
    const pierced = z > bay.aft && z < bay.fore;
    const body = (low: number, high: number) => {
      box("hull", [0, (low + high) / 2, z], [1.56 * w, high - low, dz]);
      const edge = pierced ? bay.radius : w;
      for (const s of [-1, 1]) {
        box(
          s < 0 ? "portWing" : "starboardWing",
          [(s * (edge + w * 0.78)) / 2, (low + high) / 2, z],
          [edge - w * 0.78, high - low, dz],
        );
      }
    };
    if (pierced) {
      body(b, bay.floor);
      body(bay.top, t);
    } else body(b, t);
  }
  for (const { side, a, b } of shutters(p.bayOpening))
    box("hangar", [97 * side, 3, (a + b) / 2], [2.8, 18, b - a]);
  box("hull", [0, -6, 474], [7, 11, 52]);
  box("hull", [0, -21, 461], [9, 7, 26]);
  box("keel", [0, -46, 238], [75, 34, 210]);
  box("keel", [0, -74, -237], [14, 59, 29]);
  box("keel", [0, -102, -225], [20, 16, 50]);
  const k = p.bridgeHeight / 100;
  box("bridge", [0, 59, -206], [33, 18, 340]);
  for (let i = 0; i < 6; i++)
    box("bridge", [0, 68 + (11 + 21 * i) * k, -323 - i * 11], [17, 21 * k, 44 - i * 3.4]);
  box("bridge", [0, 68 + 135 * k, -380], [32, 16 * k, 89]);
  for (const s of [-1, 0, 1]) box("engines", [s * 52, s ? -3 : 5, -425], [37, 37, 90]);
  box("engines", [0, 26, -440], [114, 10, 104]);
  box("engines", [0, -41, -408], [90, 6, 59]);
  return result;
}

/** @param p - Complete recipe. @returns Stable semantic, metrical and docking contracts for every detail. */
export function construction(p: HandParameters): AssetConstruction {
  const port = id("dock"),
    names = Object.keys(parts) as Part[],
    exactParts = names.map(id);
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-bay.radius, -110, -500]),
      max: metres(p, [bay.radius, 68 + (161 * p.bridgeHeight) / 100, 500]),
    },
    parts: names.map((name) => ({
      id: id(name),
      type: starKey(parts[name]),
      pose: origin,
      ...(name === "hull" ? {} : { parent: id("hull") }),
    })),
    slots: slots(p),
    attachments: [
      {
        id: port,
        part: id("keel"),
        contract: starKey("ventralDock"),
        version: 1,
        pose: {
          position: metres(p, [0, -110, -223]),
          rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        },
        required: true,
        tolerance: 0.001,
      },
    ],
    supports: [],
    colliders: contacts(p),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      exactParts,
      ports: [port],
      deviation:
        ((limit.deviation * p.length) / 1000) * Math.max(1, p.beam / 100, p.bridgeHeight / 100),
    })),
  };
}
