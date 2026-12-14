import type {
  AssetConstruction,
  AssetPart,
  SurfaceSlot,
  AttachmentPort,
  SupportPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Car, V } from "./mesh";
import { place, pose, local } from "./track";
import { slot } from "../fabrication/panels";
import { key } from "./parameters";
import { finishID, substance, transmission } from "./materials";

/** @param path - Fully qualified occurrence key. @returns Checked SDK local ID. */
const id = (path: string) => parseLocalId(path, "/trains/parts");
const zero: V = [0, 0, 0];
/** @param at - Point in section coordinates. @param parent - Parent datum in
 * the same axes. @returns Relative pose. Only roots introduce rotations. */
function offset(at: V, parent: V = zero): LocalPose {
  return {
    position: [at[0] - parent[0], at[1] - parent[1], at[2] - parent[2]],
    rotation: [0, 0, 0, 1],
  };
}
/** @param cars - Body and its swivelling assemblies.
 * @returns One independently streamable recipe. The shared train root is an
 * identity frame, never a second copy of the vehicle's world translation.
 * Each joint belongs to one car, even when its neighbour is not resident. */
export function construction(cars: readonly Car[]): AssetConstruction {
  const body = cars[0];
  if (!body) throw Error("Missing rail body");
  const root = id("train"),
    unit = id(body.d.id);
  const parts: AssetPart[] = [{ id: root, type: key("Train"), pose: offset(zero) }],
    slots: SurfaceSlot[] = [],
    attachments: AttachmentPort[] = [],
    supports: SupportPort[] = [],
    colliders: ColliderRecipe[] = [];
  const levels = [0, 1, 2].map(() => new Array<AssetPart["id"]>());
  for (const t of cars) {
    const section = id(t.d.id),
      main = t === body;
    parts.push({
      id: section,
      parent: main ? root : unit,
      type: key(main ? "Stock-" + body.d.kind : "Bogie"),
      pose: main
        ? pose(t.d)
        : pose({ origin: local(body.d, t.d.origin), yaw: t.d.yaw - body.d.yaw }),
    });
    const points = new Map(t.parts.map((part) => [part.id, part.at]));
    /** @param path - Section-local owner. @returns A known datum or fail closed. */
    function datum(path: string) {
      const v = points.get(path);
      if (!v) throw Error("Unknown train component " + path);
      return v;
    }
    /** @param name - Local path. @returns Address including the car and any truck. */
    const name = (path: string) => id(t.d.id + "." + path);
    for (const part of t.parts) {
      const owner = name(part.id),
        dot = part.id.lastIndexOf("."),
        parent = part.id.slice(0, dot);
      parts.push({
        id: owner,
        type: key(part.type),
        parent: dot < 0 ? section : name(parent),
        pose: offset(part.at, dot < 0 ? zero : datum(parent)),
      });
      for (const [level, exact] of levels.entries()) if (part.last >= level) exact.push(owner);
      for (const paint of new Set(part.paints))
        slots.push({
          id: slot(owner, paint),
          part: owner,
          appearance: finishID(paint),
          substance: key(substance[paint]),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: transmission(t.p) }
              : { kind: "opaque" },
        });
    }
    for (const q of t.ports) {
      const fields = {
        id: name(q.id + "." + q.suffix),
        part: name(q.id),
        contract: key(q.role),
        version: 1,
        pose: offset(q.at, datum(q.id)),
        required: true,
        tolerance: 0.001,
      };
      if (q.role === "railContact" || q.role === "guideContact") {
        // An interface allowance per patch, not a simulated axle-load distribution.
        supports.push({ ...fields, mode: "requiresSupport", loadNewtons: 98000 });
      } else attachments.push(fields);
    }
    for (const b of t.proxies)
      colliders.push({
        id: name(b.id + "." + b.suffix),
        part: name(b.id),
        response: "solid",
        pose: offset(b.at, datum(b.id)),
        shape: { kind: "box", size: b.size },
      });
  }
  const { d } = body;
  // Sweep all four corners including mirrors, turned bogie corners and
  // projecting gangways. The next body is not owned by this recipe. The
  // angular envelope adds space for the outward corner of a 60-degree join.
  const x = d.width / 2 + 1.9,
    z = d.length / 2 + 5.8;
  const corners = [-x, x].flatMap((w) => [-z, z].map((l) => place(d, [w, 0, l])));
  const xs = corners.map((c) => c[0]),
    zs = corners.map((c) => c[2]);
  const ports = [...attachments, ...supports].map((p) => p.id);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    parts,
    slots,
    colliders,
    attachments,
    supports,
    bounds: {
      min: [Math.min(...xs), -0.4, Math.min(...zs)],
      max: [Math.max(...xs), d.deck + Math.max(6, d.height + 2.5), Math.max(...zs)],
    },
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("rigidStock") },
    lods: levels.map((exactParts, level) => ({
      level,
      exactParts,
      ports,
      deviation: [0, 0.45, 1.8][level] ?? 0,
      maxTriangles: limits[level] ?? 0,
      maxBytes: Math.min(16 * 1024 * 1024, (limits[level] ?? 0) * 84),
    })),
  };
}
/** Worst-case indexed triangle sizes use three unshared position/normal
 * tuples and three 32-bit indices. The writer also enforces exact bytes. */
export const limits = [160000, 84000, 36000];
