import type { AssetConstruction, AssetPart, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { metres } from "../cruiser/mesh";
import { components } from "./components";
import { slots } from "./slots";
import { parts } from "./materials";
import type { Part } from "./materials";
import type { MunificentParameters } from "./parameters";
import { station } from "./profile";
import { reach } from "./wings";

// Worst case per triangle is three vertices of six floats plus three Uint16
// indices, or 3 × (24 + 2) = 78 bytes. The quad writer shares the diagonal
// within each panel. Detailed fixtures measure the tighter resident cost.
export const limits = [
  { maxTriangles: 50000, maxBytes: 3900000, deviation: 0 },
  { maxTriangles: 19000, maxBytes: 1482000, deviation: 12 },
  { maxTriangles: 7000, maxBytes: 546000, deviation: 32 },
] as const;
const id = (name: string) => parseLocalId(name, "");
// Root assemblies share the drawing origin so that the same contact points
// and vertex transforms are valid throughout the articulation hierarchy.
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/**
 * @param p - Complete dimension assignment.
 * @returns Compound contact approximation in metres, independent of visual LOD.
 * Optical rays use the actual surface ranges. Contact slabs deliberately omit
 * small fittings and aerials, which would otherwise snag passing objects.
 */
function contacts(p: MunificentParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: Part, at: Vec3, extent: Vec3) => {
    result.push({
      id: id(part + "." + String(result.length)),
      part: id(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, extent) },
      pose: { position: metres(p, at), rotation: origin.rotation },
    });
  };
  // The girder and lower shoe finish behind the two projecting leaves.
  box("hull", [0, 1, 138], [151, 48, 290]);
  box("hull", [0, 3, 326], [58, 34, 86]);
  box("hull", [0, -48, 193], [93, 20, 220]);
  box("waist", [0, -14, -81], [76, 104, 167]);
  box("engines", [0, 0, -271], [179, 64, 213]);
  box("bridge", [0, 48, 152], [40, 44, 303]);
  box("bridge", [0, 90, 337], [56, 40, 77]);
  for (const s of [-1, 1]) {
    // Sample at the centre of ten equal strips per leaf. The throat remains
    // free through the last strip, even with the smallest transverse scale.
    for (let i = 0; i < 10; i++) {
      const [z, l, r, h, y] = station(25 + i * 50);
      box(
        s < 0 ? "portShell" : "starboardShell",
        [(s * (l + r)) / 2, (h + y) / 2, z],
        [r - l, h - y, 50],
      );
    }
    for (let i = 0; i < 6; i++) {
      const [z, l, r, h, y] = station(-472 + i * 56);
      box("hood", [(s * (l + r)) / 2, (h + y) / 2, z], [r - l, h - y, 56]);
    }
    const span = reach(p) - 42;
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      box("wings", [s * (42 + t * span), 27, -91 + t * 7], [span / 4, 16, 110 - 70 * t]);
    }
    const height = (83 * p.finHeight) / 100;
    box("fins", [0, s * ((s > 0 ? 55 : 54) + height / 2), -237], [20, height, 55]);
  }
  return result;
}

/**
 * @param p - Complete validated class parameters.
 * @returns Canonical construction. Each child stores a parent-relative
 * translation even though all drawing measurements are absolute. Subtraction
 * happens before scaling, so a nonuniform beam cannot displace a nested port.
 */
export function construction(p: MunificentParameters): AssetConstruction {
  const width = reach(p),
    fin = (83 * p.finHeight) / 100;
  const children = components(p);
  const names = Object.keys(parts) as Part[];
  const roots: AssetPart[] = names.map((name) => ({
    id: id(name),
    type: starKey(parts[name]),
    pose: origin,
    ...(name === "hull" ? {} : { parent: id("hull") }),
  }));
  const datums = new Map<string, Vec3>(names.map((name) => [name, origin.position]));
  for (const item of children) {
    const parent = item.id.slice(0, item.id.lastIndexOf("."));
    const base = datums.get(parent);
    if (!base) throw new RangeError("Missing parent datum for " + item.id);
    const [x, y, z] = item.centre;
    datums.set(item.id, item.centre);
    roots.push({
      id: id(item.id),
      type: starKey(item.type),
      parent: id(parent),
      pose: {
        position: metres(p, [x - base[0], y - base[1], z - base[2]]),
        rotation: origin.rotation,
      },
    });
  }
  const port = id("ventralDock");
  // The dock datum is at -58. Its face is two units below, rotated 90 degrees
  // about X, which sends the attachment's +Z direction down the negative Y axis.
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: {
      min: metres(p, [-width, -54 - fin, -500]),
      max: metres(p, [width, Math.max(142, 55 + fin), 500]),
    },
    parts: roots,
    slots: slots(p, children),
    attachments: [
      {
        id: port,
        part: id("hull.keel.dock"),
        contract: starKey("ventralDock"),
        version: 1,
        pose: { position: metres(p, [0, -2, 0]), rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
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
      // Structural groups whose faces are entirely owned by their children
      // stay in the hierarchy. Only real hit surfaces belong in exactParts.
      exactParts: [
        ...names.filter((n) => n !== "wings" && n !== "hood"),
        ...children.filter((c) => c.lastLOD >= level).map((c) => c.id),
      ].map(id),
      ports: [port],
      deviation:
        ((limit.deviation * p.length) / 1000) *
        Math.max(1, p.beam / 100, p.finHeight / 100, p.wingSpan / 100),
    })),
  };
}
