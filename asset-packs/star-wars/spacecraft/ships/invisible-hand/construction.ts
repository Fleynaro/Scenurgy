import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { parts } from "../cruiser/materials";
import type { Part } from "../cruiser/materials";
import { metres } from "../cruiser/mesh";
import { bay, frames, frame } from "./loft";
import { shutters } from "./shutter-plan";
import type { HandParameters } from "./parameters";
import { slots } from "./materials";
import { grievousSpinePortal as g, salonJunction as j } from "./room-mounts";

/** Three unshared vertices and three short indices cost at most 78 bytes per triangle. */
export const limits = [
  { maxTriangles: 45000, maxBytes: 3510000, deviation: 0 },
  { maxTriangles: 14500, maxBytes: 1131000, deviation: 4 },
  { maxTriangles: 5400, maxBytes: 421200, deviation: 12 },
] as const;

const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Complete shape. @returns Kinematic stock with a transverse void.
 * The outer rind is approximate, but both stern-retracting decks use their exact shutter travel.
 */
function contacts(p: HandParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: string, centre: Vec3, size: Vec3, stableKey?: string) => {
    result.push({
      id: id(part + "." + (stableKey ?? String(result.length))),
      part: id(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, size) },
      pose: { position: metres(p, centre), rotation: origin.rotation },
    });
  };
  // The legacy capital contact boxes are filled envelopes. Partition just
  // the carrier box intersecting an occupied room; a viewport cut in the
  // mesh must not leave the entire room filled with a solid collider.
  const hollow = (part: Part, centre: Vec3, size: Vec3, voidLo: Vec3, voidHi: Vec3) => {
    type Triple = [number, number, number];
    const axes = [0, 1, 2] as const;
    const tuple = (fn: (i: 0 | 1 | 2) => number): Triple => [fn(0), fn(1), fn(2)];
    const lo = tuple((i) => centre[i] - size[i] / 2),
      hi = tuple((i) => centre[i] + size[i] / 2);
    const a = tuple((i) => Math.max(lo[i], voidLo[i])),
      b = tuple((i) => Math.min(hi[i], voidHi[i]));
    if (axes.some((i) => a[i] >= b[i])) {
      box(part, centre, size);
      return;
    }
    const block = (l: Triple, h: Triple) => {
      if (axes.every((i) => h[i] > l[i]))
        box(
          part,
          tuple((i) => (l[i] + h[i]) / 2),
          tuple((i) => h[i] - l[i]),
        );
    };
    for (const i of axes) {
      const left: Triple = [...hi],
        right: Triple = [...lo];
      left[i] = a[i];
      right[i] = b[i];
      block(lo, left);
      block(right, hi);
      lo[i] = a[i];
      hi[i] = b[i];
    }
  };
  for (const [i, [z0]] of frames.entries()) {
    const next = frames[i + 1];
    if (!next) break;
    const dz = next[0] - z0,
      z = z0 + dz / 2;
    const [, w, t, b] = frame(z);
    const pierced = z > bay.aft && z < bay.fore;
    const body = (low: number, high: number) => {
      const centre: Vec3 = [0, (low + high) / 2, z],
        size: Vec3 = [1.56 * w, high - low, dz];
      if (p.embeddedLevels && z0 < 333 && next[0] > 319)
        hollow("hull", centre, size, [-7, 31.7, 319], [7, 36.4, 333]);
      else box("hull", centre, size);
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
  for (const { id: leaf, x, a, b, thickness } of shutters(p.bayOpening))
    box(leaf, [x, 3, (a + b) / 2], [thickness, 18, b - a]);
  box("hull", [0, -6, 474], [7, 11, 52]);
  box("hull", [0, -21, 461], [9, 7, 26]);
  box("keel", [0, -46, 238], [75, 34, 210]);
  box("keel", [0, -74, -237], [14, 59, 29]);
  box("keel", [0, -102, -225], [20, 16, 50]);
  const k = p.bridgeHeight / 100;
  box("bridge", [0, 59, -206], [33, 18, 340]);
  for (let i = 0; i < 6; i++)
    box("bridge", [0, 68 + (11 + 21 * i) * k, -323 - i * 11], [17, 21 * k, 44 - i * 3.4]);
  const podCentre: Vec3 = [0, 68 + 135 * k, -380],
    podSize: Vec3 = [32, 16 * k, 89];
  hollow(
      "bridge",
      podCentre,
      podSize,
      [-14, 68 + (j.floor - 68) * k, j.z - 2.0],
      [14, 68 + (206.2 - 68) * k, -333],
    );
  for (const s of [-1, 0, 1]) box("engines", [s * 52, s ? -3 : 5, -425], [37, 37, 90]);
  box("engines", [0, 26, -440], [114, 10, 104]);
  box("engines", [0, -41, -408], [90, 6, 59]);

  // At Grievous's physical coupling only the four sides of the actual
  // throat are solid. A filled contact box across the old cap would turn
  // the open passage into an invisible wall. Keep the collider IDs
  // independent of optional cabin or escape-pod stock.
  const coupling = "bridge.grievous-seat";
  const z = (g.back + g.front) / 2, depth = g.front - g.back;
  const y = (g.floor + g.head) / 2, height = g.head - g.floor;
  const panel = 0.16; // Sub-floor and jamb backing thickness in drawing metres.
  const outer = 2 * (g.halfWidth + panel);
  box(coupling, [0, g.floor - panel / 2, z], [outer, panel, depth], "floor");
  box(coupling, [0, g.head + panel / 2, z], [outer, panel, depth], "head");
  for (const side of [-1, 1] as const)
    box(coupling, [side * (g.halfWidth + panel / 2), y, z], [panel, height, depth],
      side < 0 ? "port" : "starboard");
  return result;
}

/** @param p - Complete recipe. @returns Stable semantic, metrical and docking contracts for every detail. */
export function construction(p: HandParameters): AssetConstruction {
  const port = id("dock"),
    names = Object.keys(parts) as Part[],
    leaves = shutters(p.bayOpening).map((leaf) => id(leaf.id)),
    portablePlates = [
      { name: "bridge.grievous-seat", parent: "hull", palette: "hull" },
      { name: "bridge.salon.visor", parent: "bridge", palette: "bridge" },
      { name: "bridge.salon.chin", parent: "bridge", palette: "bridge" },
    ] as const,
    exactParts = [...names.map(id), ...leaves, ...portablePlates.map((plate) => id(plate.name))];
  const baseSlots = slots(p);
  const leafSlots = baseSlots.filter((slot) =>
    /^hangar\.(slate|ash|steel|trench|carbon|shell)$/.test(slot.id),
  );
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-bay.radius, -110, -500]),
      max: metres(p, [bay.radius, 68 + (161 * p.bridgeHeight) / 100, 500]),
    },
    parts: [
      ...names.map((name) => ({
        id: id(name),
        type: starKey(parts[name]),
        pose: origin,
        ...(name === "hull" ? {} : { parent: id("hull") }),
      })),
      ...portablePlates.map(({ name, parent }) => ({
        id: id(name),
        type: starKey(parts[parent]),
        pose: origin,
        parent: id(parent),
      })),
      ...leaves.map((leaf) => ({
        id: leaf,
        parent: id("hangar"),
        type: starKey(parts.hangar),
        pose: origin,
      })),
    ],
    slots: [
      ...baseSlots,
      ...portablePlates.flatMap(({ name, palette }) =>
        baseSlots.filter((slot) => slot.part === palette).map((slot) => ({
          ...slot,
          part: id(name),
          id: id(name + slot.id.slice(palette.length)),
        })),
      ),
      ...leaves.flatMap((leaf) =>
        leafSlots.map((slot) => ({
          ...slot,
          part: leaf,
          id: id(leaf + slot.id.slice("hangar".length)),
        })),
      ),
    ],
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
