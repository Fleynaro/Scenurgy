import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";
import { azimuth, flank, local, opening } from "./courses";
import { axis, dishPoint, lift, seat } from "./frame";
import { owners, parts, slots } from "./materials";
import type { DeathStarParameters } from "./parameters";
import { floor } from "./trench";

/** A single indexed triangle uses at most three unshared position/normal pairs and three shorts. */
export const limits = [50000, 21000, 7800].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Admitted dimensions. @returns Coarse contact stock in metres.
 * Horizontal runs terminate on the same flank as the exposed decks. One full
 * sphere would create an invisible wall across the entire unfinished volume.
 */
function contacts(p: DeathStarParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const radius = p.diameter / 2;
  const scale = ([x, y, z]: Vec3): Vec3 => [x * radius, y * radius, z * radius];
  const yaw = Math.atan2(-flank[2], flank[0]) / 2;
  const rotation: LocalPose["rotation"] = [0, Math.sin(yaw), 0, Math.cos(yaw)];
  const step = 0.16;
  // Resolve the dish plane in the cut frame. These stock runs extend
  // transversely, so each can stop independently before entering the bowl.
  const nx = axis[0] * flank[0] + axis[2] * flank[2],
    nz = axis[2] * flank[0] - axis[0] * flank[2];
  for (let j = -6; j <= 6; j++) {
    const y = j * step;
    const reach = Math.sqrt((j === 0 ? floor * floor : 1) - y * y);
    const limit = reach * Math.cos(opening(y, p.incompleteness));
    const height = Math.min(step, 2 * (1 - Math.abs(y)));
    for (let k = -6; k <= 6; k++) {
      const left = Math.max(-reach, (k - 0.5) * step),
        right = Math.min(limit, (k + 0.5) * step);
      if (right <= left) continue;
      const x = (left + right) / 2;
      const half = Math.sqrt(reach * reach - x * x);
      // Clip at the innermost seat plane, taking the most exposed corner
      // of the box. Only the carriage contacts should move above this plane.
      const clearance =
        (seat - 0.083 - axis[1] * (y + height / 2) - Math.max(nx * left, nx * right)) / nz;
      const front = Math.min(half, clearance);
      if (front <= -half) continue;
      result.push({
        id: id("shell." + String(result.length)),
        part: id(j === 0 ? "trench" : "hull"),
        response: "solid",
        shape: { kind: "box", size: scale([right - left, height, front + half]) },
        pose: { position: scale(local(x, y, (front - half) / 2)), rotation },
      });
    }
  }
  const depth = seat + lift(p);
  // Short, overlapping contacts follow the inclined rim, leaving the central bowl lower.
  for (let i = 0; i < 16; i++) {
    result.push({
      id: id("lip." + String(i)),
      part: id("dish"),
      response: "solid",
      shape: { kind: "sphere", radius: 0.056 * radius },
      pose: {
        position: scale(dishPoint(0.255, (i * Math.PI) / 8, depth - 0.052)),
        rotation: origin.rotation,
      },
    });
  }
  result.push({
    id: id("boss"),
    part: id("dish"),
    response: "solid",
    shape: { kind: "sphere", radius: 0.21 * radius },
    pose: { position: scale(dishPoint(0, 0, depth - 0.29)), rotation: origin.rotation },
  });
  return result;
}

/** @param p - Admitted station. @returns Stable part, port and contact evidence independent of render LOD. */
export function construction(p: DeathStarParameters): AssetConstruction {
  const radius = p.diameter / 2;
  const extent = radius * 1.001;
  // Project the moving rim circle onto each world axis. Its axial height may
  // exceed the parent sphere even when the full diameter is unchanged.
  const high = (direction: number) =>
    Math.max(
      extent,
      radius * ((seat + lift(p) + 0.005) * direction + 0.291 * Math.sqrt(1 - direction ** 2)),
    );
  const port = id("dock"),
    names = owners(p);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: [-extent, -extent, -extent],
      max: [high(axis[0]), high(axis[1]), high(axis[2])],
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
        part: id("trench"),
        contract: starKey("equatorialDock"),
        version: 1,
        required: true,
        tolerance: 0.05,
        pose: {
          position: [-flank[0] * floor * radius, 0, -flank[2] * floor * radius],
          rotation: [0, Math.sin((azimuth - Math.PI) / 2), 0, Math.cos((azimuth - Math.PI) / 2)],
        },
      },
    ],
    supports: [],
    colliders: contacts(p),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      exactParts: names.map(id),
      ports: [port],
      deviation: level === 0 ? 0 : radius * (p.incompleteness ? 0.8 : level === 1 ? 0.02 : 0.06),
    })),
  };
}
