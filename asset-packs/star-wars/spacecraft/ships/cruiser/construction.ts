import type { AssetConstruction, AssetLod, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { bridgeY, doorTravel } from "./decks";
import { drives } from "./drives";
import { starKey } from "./identity";
import { parts, surfaceSlots } from "./materials";
import type { Part } from "./materials";
import { metres } from "./mesh";
import type { ArclightParameters } from "./parameters";
import { between, stations } from "./wings";

/** Immutable, host-admissible output ceilings. Each hard quad needs four XYZ pairs
 * and six 16-bit indices. Even a wholly triangular draw costs at most 78 bytes per triangle.
 */
export const limits = [
  { maxTriangles: 48000, maxBytes: 3744000, deviation: 0 },
  { maxTriangles: 15000, maxBytes: 1170000, deviation: 5 },
  { maxTriangles: 3500, maxBytes: 273000, deviation: 15 },
] as const;

/** @param name - Stable local contract name. @returns SDK-checked identifier. */
const local = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Checked family assignments. @returns Compound kinematic contact stock.
 * Intervals approximate the swept outer skin independently of tessellation. In
 * particular, neither the two-pronged bow nor the deck well is bridged by a single box.
 */
function contacts(p: ArclightParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  /** @param part - Shared semantic owner. @param name - Permanent local feature.
   * @param centre - Drawing centre. @param size - Full drawing extents.
   */
  function box(part: Part, name: string, centre: Vec3, size: Vec3): void {
    result.push({
      id: local(part + "." + name),
      part: local(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, size) },
      pose: { position: metres(p, centre), rotation: origin.rotation },
    });
  }
  box("hull", "pan", [0, -19.5, -44], [126, 25, 612]);
  box("hull", "island", [0, 10, -205], [128, 44, 270]);
  box("hull", "lip", [0, 10, 248], [110, 44, 32]);
  box("hull", "transom", [0, 0, -340], [320, 60, 144]);
  for (const sign of [-1, 1]) {
    box("hull", sign > 0 ? "right" : "left", [51 * sign, 11, 81], [34, 40, 302]);
    box(
      "hangar",
      sign > 0 ? "right" : "left",
      [(doorTravel(p.bayOpening) + 17) * sign, 33.6, 79.5],
      [34, 2.8, 299],
    );
    for (const [i, a] of stations.entries()) {
      const b = stations[i + 1];
      if (!b) break;
      const [z, l, r, h] = between(a, b, 0.5);
      box(
        sign > 0 ? "starboardWing" : "portWing",
        "rib" + String(i),
        [(sign * (l + r)) / 2, 0, z],
        [r - l, h * 1.21, b[0] - a[0]],
      );
    }
  }
  const high = bridgeY(p.bridgeHeight, 138);
  box("bridge", "foot", [0, 46, -220], [114, 33, 218]);
  box("bridge", "tower", [0, (high + 60) / 2, -263], [52, high - 60, 77]);
  box("bridge", "crown", [0, bridgeY(p.bridgeHeight, 126), -265], [94, p.bridgeHeight * 0.2, 78]);
  box("keel", "spine", [0, -42, -65], [69, 24, 365]);
  box("keel", "dock", [0, -60, -31], [45, 12, 45]);
  for (const [i, { x, radius }] of drives(p.engineCount).entries())
    box("engines", "drive" + String(i), [x, 0, -456], [1.7 * radius, 1.7 * radius, 88]);
  return result;
}

/** @param p - Pinned physical and finish controls. @returns Complete representation-independent SDK evidence.
 * All subassemblies share a ship-local origin. Port forward is the outward direction of
 * the bottom docking pad, so a +90 degree X rotation maps local +Z to vessel -Y.
 */
export function construction(p: ArclightParameters): AssetConstruction {
  const names = Object.keys(parts) as Part[];
  const exactParts = names.map(local);
  const port = local("dock");
  const lods: AssetLod[] = limits.map((limit, level) => ({
    ...limit,
    level,
    deviation:
      ((limit.deviation * p.length) / 1000) * Math.max(1, p.beam / 100, p.bridgeHeight / 100),
    exactParts,
    ports: [port],
  }));
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-265, -66, -500]),
      max: metres(p, [265, bridgeY(p.bridgeHeight, 164), 500]),
    },
    parts: names.map((name) => ({
      id: local(name),
      type: starKey(parts[name]),
      pose: origin,
      ...(name === "hull" ? {} : { parent: local("hull") }),
    })),
    slots: surfaceSlots(p),
    attachments: [
      {
        id: port,
        part: local("keel"),
        contract: starKey("ventralDock"),
        version: 1,
        pose: { position: metres(p, [0, -66, -31]), rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
        required: true,
        tolerance: 0.001,
      },
    ],
    supports: [],
    colliders: contacts(p),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods,
  };
}
