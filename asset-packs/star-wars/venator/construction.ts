import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { parts } from "../cruiser/materials";
import type { Part } from "../cruiser/materials";
import { metres } from "../cruiser/mesh";
import { gap, track } from "./decks";
import { drives } from "./drives";
import { frames, section } from "./loft";
import type { VenatorParameters } from "./parameters";
import { slots } from "./materials";

/** Near reserves no more than the existing gallery allowance. Unshared triangles
 * need 3 × 6 float components plus 3 short indices, i.e. 78 bytes in the worst case. */
export const limits = [
  { maxTriangles: 45000, maxBytes: 3510000, deviation: 0 },
  { maxTriangles: 14500, maxBytes: 1131000, deviation: 4 },
  { maxTriangles: 4000, maxBytes: 312000, deviation: 12 },
] as const;
const id = (key: string) => parseLocalId(key, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param params - Shape assignments. @returns Coarse kinematic contact stock.
 * Centre stock stops at the well floor. Leaves are separate from the hull and
 * follow the aperture width at the midpoint of each tapered track segment.
 */
function contacts(params: VenatorParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: Part, name: string, centre: Vec3, size: Vec3) => {
    result.push({
      id: id(part + "." + name),
      part: id(part),
      response: "solid",
      shape: { kind: "box", size: metres(params, size) },
      pose: { position: metres(params, centre), rotation: origin.rotation },
    });
  };
  for (const [i, f] of frames.entries()) {
    const next = frames[i + 1];
    if (!next) break;
    const d = next[0] - f[0],
      z = f[0] + d / 2;
    const [, l, r, h, e] = section(z),
      floor = -0.86 * h;
    const well = f[0] >= 18 && f[0] < 492;
    const roof = well ? 0 : h;
    box("hull", "section" + String(i), [0, (floor + roof) / 2, z], [2 * l, roof - floor, d]);
    for (const s of [1, -1]) {
      const wing = s > 0 ? "starboardWing" : "portWing";
      const key = wing + String(i);
      box(wing, "rib" + String(i), [(s * (l + r)) / 2, 0, z], [r - l, h * 0.9 + e, d]);
      if (!well) continue;
      box("hull", key, [s * (l - 2), h / 2, z], [4, h, d]);
      const edge = gap(params.bayOpening, z),
        w = track(z);
      box("hangar", key, [(s * (w + edge)) / 2, h + 2, z], [w - edge, 4, d]);
    }
  }
  const k = params.bridgeHeight / 100;
  box("bridge", "island", [0, 44 + 22 * k, -203], [120, 44 * k, 241]);
  for (const s of [-1, 1]) {
    box("bridge", s > 0 ? "right" : "left", [s * 24, 44 + 116 * k, -213], [31, 26 * k, 129]);
    box("bridge", s > 0 ? "rightStem" : "leftStem", [s * 23, 44 + 72 * k, -226], [26, 68 * k, 72]);
  }
  box("keel", "spine", [0, -43, -93], [69, 25, 366]);
  box("keel", "pad", [0, -60, -65], [18, 10, 20]);
  box("engines", "tail", [0, 4, -414], [39, 68, 118]);
  for (const [i, d] of drives.entries()) {
    box(
      "engines",
      "nozzle" + String(i),
      [d.x, d.y, (d.end - 355) / 2],
      [1.7 * d.radius, 1.7 * d.radius, -355 - d.end],
    );
  }
  return result;
}

/** @param p - Complete ship. @returns Invariant pick identities and outward facing
 * docking frame. X is scaled independently. The bridge stretch starts at deck level.
 */
export function construction(p: VenatorParameters): AssetConstruction {
  const port = id("dock"),
    names = Object.keys(parts) as Part[],
    exactParts = names.map(id);
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-241, -65, -500]),
      max: metres(p, [241, 44 + (131 * p.bridgeHeight) / 100, 500]),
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
        pose: { position: metres(p, [0, -65, -65]), rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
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
