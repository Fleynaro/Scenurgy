import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { components, owners, slots } from "./materials";
import type { Part } from "./materials";
import type { LaatParameters } from "./parameters";
import { leaves, sidePoint, floor, lintel } from "./layout";
import { sideCentre } from "./blisters";
import { wingCentre } from "./wings";

/** Worst case is three XYZ and normal tuples plus three 16-bit indices per triangle. */
export const limits = [50000, 22000, 6500].map((maxTriangles, level) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
  deviation: level === 0 ? 0 : level === 1 ? 0.125 : 0.33,
}));
const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
/** @param p - Complete transport controls. @returns LOD-invariant occupancy, optics and part interfaces.
 * Side openings keep real negative space. Slicing the raked leaves into thin
 * horizontal contact strips keeps the front edge close to its physical jamb.
 */
export function construction(p: LaatParameters): AssetConstruction {
  const s = p.length / 17.69,
    halfSpan = (8.5 * p.wingspan) / 100;
  const metric = ([x, y, z]: Vec3): Vec3 => [x * s, y * s, z * s];
  const names = owners(p),
    exactParts = names.map(id);
  const colliders: ColliderRecipe[] = [];
  /** @param part - Stable owner. @param label - Feature key. @param centre - Proxy centre.
   * @param size - Full extents. @param angle - Signed local roll around Z.
   */
  function box(part: Part, label: string, centre: Vec3, size: Vec3, angle = 0) {
    colliders.push({
      id: id(part + "." + label),
      part: id(part),
      response: "solid",
      pose: {
        position: metric(centre),
        rotation: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)],
      },
      shape: { kind: "box", size: metric(size) },
    });
  }
  const sphere = (part: Part, key: string, centre: Vec3, r: number) => {
    colliders.push({
      id: id(part + "." + key),
      part: id(part),
      response: "solid",
      pose: { position: metric(centre), rotation: origin.rotation },
      shape: { kind: "sphere", radius: s * r },
    });
  };
  box("cabin", "sole", [0, 0.2, -1.65], [3.83, 0.4, 7.26]);
  box("cabin", "ceiling", [0, 3.16, -0.62], [2.67, 0.44, 5.9]);
  box("hull", "forebody", [0, 1.56, 4.18], [2.82, 2.89, 4.12]);
  box("hull", "prow", [0, 1.71, 6.33], [1.57, 2.62, 1.0]);
  box("hull", "crown", [0, 4.4, -1.2], [2.28, 2.16, 7.12]);
  box("hull", "rear", [0, 2.07, -4.54], [2.86, 3.9, 1.69]);
  box("hull", "tail", [0, 3.54, -6.39], [2.27, 2.45, 3.7]);
  box("canopy", "front", [0, 3.61, 5.13], [1.34, 1.22, 2.34]);
  box("canopy", "rear", [0, 4.27, 3.13], [1.48, 1.71, 1.94]);
  for (const sign of [-1, 1]) {
    const part = sign === 1 ? "starboardWing" : "portWing";
    const label = sign === 1 ? "right" : "left";
    const run = halfSpan - 1.05;
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5;
      box(
        part,
        "rib" + String(k),
        [sign * (1.05 + run * t), 5.68 - 3.53 * t, -4.26 + 0.89 * t],
        [Math.hypot(run, 3.53) / 5, 0.17, 5.4 - 3.76 * t],
        -sign * Math.atan2(3.53, run),
      );
    }
    const [cx, cy, cz] = wingCentre(p.wingspan);
    sphere(part, "globe", [cx * sign, cy, cz], 0.8);
    if (p.sidePods) sphere("pods", label, sideCentre(sign), 0.93);
    box("nacelles", label, [1.69 * sign, 6.36, -2.23], [0.85, 0.87, 11.55]);
    for (const [i, leaf] of leaves(p.doorOpening).entries())
      for (let j = 0; j < 6; j++) {
        const h = (lintel - floor) / 6,
          centre = sidePoint(sign, floor + h * (j + 0.5), (leaf.lo + leaf.hi) / 2, leaf.offset);
        box("doors", label + String(i) + "." + String(j), centre, [0.084, h, leaf.hi - leaf.lo]);
      }
  }
  const port = id("boarding");
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: { min: metric([-halfSpan, 0, -8.845]), max: metric([halfSpan, 6.94, 8.845]) },
    parts: names.map((part) => ({
      id: id(part),
      pose: origin,
      type: starKey(components[part]),
      ...(part === "hull" ? {} : { parent: id("hull") }),
    })),
    slots: slots(p),
    colliders,
    body: { kind: "kinematic" },
    supports: [],
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    attachments: [
      {
        id: port,
        part: id("cabin"),
        contract: starKey("boardingDeck"),
        pose: { position: metric([0, floor, 0]), rotation: origin.rotation },
        required: true,
        tolerance: 0.001,
        version: 1,
      },
    ],
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: limit.deviation * s,
      ports: [port],
      exactParts,
    })),
  };
}
