import type {
  AssetConstruction,
  AssetPart,
  SurfaceSlot,
  ColliderRecipe,
  SupportPort,
  AttachmentPort,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { place } from "./layout";
import { slot } from "./mesh";
import type { Bus, V } from "./mesh";
import { key } from "./parameters";
import { finishID, substance, transmission } from "./materials";

/** @param path - Assembly-specific hierarchical name. @returns Validated address. */
const local = (path: string) => parseLocalId(path, "/buses/parts");
/** @param v - Unit-space vector. @param k - Common vehicle scale.
 * @returns Scaled vector, applied exactly once at each reference edge. */
const scale = ([x, y, z]: V, k: number): V => [x * k, y * k, z * k];
/** @param at - Unit datum. @param parent - Parent datum in the same axes.
 * @param k - Scale. @param yaw - Radians around +Y, used on unit roots only.
 * @returns Parent-relative pose. Quaternions encode half the physical angle. */
function pose(at: V, parent: V, k: number, yaw = 0): LocalPose {
  return {
    position: scale([at[0] - parent[0], at[1] - parent[1], at[2] - parent[2]], k),
    rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
  };
}
const zero: V = [0, 0, 0];
/** @param units - Fully resolved fabrication plans, with no vertex buffers.
 * @returns Stable part frames, surface bindings, ports and kinematic proxy.
 * Only section roots carry yaw. The vehicle root is at the road origin. Absolute
 * section yaw and translation are already relative to that common parent. */
export function construction(units: readonly Bus[]): AssetConstruction {
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [],
    colliders: ColliderRecipe[] = [],
    supports: SupportPort[] = [],
    attachments: AttachmentPort[] = [];
  const rootID = local("bus");
  parts.push({ id: rootID, type: key("Bus"), pose: pose(zero, zero, 1) });
  const levels: string[][] = [[], [], []];
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity,
    top = 0;
  for (const t of units) {
    const { p, d } = t,
      k = p.scale,
      root = local(d.id);
    parts.push({
      id: root,
      type: key("BusSection"),
      pose: pose(d.origin, zero, k, d.yaw),
      parent: rootID,
    });
    const datums = new Map(t.parts.map((part) => [part.id, part.at]));
    /** @param id - Unit-local part. @returns Datum, or fail before publishing an orphan. */
    function datum(id: string) {
      const v = datums.get(id);
      if (!v) throw Error("Missing bus part " + id);
      return v;
    }
    /** @param id - Part address. @returns Fully qualified occurrence. */
    const name = (id: string) => local(d.id + "." + id);
    /** @param id - Owning component. @param role - Contract type.
     * @param at - Local mounting centre. @param suffix - Unique end of the join. */
    function port(id: string, role: string, at: V, suffix: string) {
      attachments.push({
        id: name(id + "." + suffix),
        part: name(id),
        contract: key(role),
        version: 1,
        pose: pose(at, datum(id), k),
        required: true,
        tolerance: 0.001,
      });
    }
    /** @param id - Part owning the box. @param at - Centre in unit coordinates.
     * @param dimensions - Full sizes before scale. */
    function proxy(id: string, at: V, dimensions: V) {
      colliders.push({
        id: name(id + ".proxy"),
        part: name(id),
        response: "solid",
        pose: pose(at, datum(id), k),
        shape: { kind: "box", size: scale(dimensions, k) },
      });
    }
    for (const part of t.parts) {
      const id = name(part.id),
        dot = part.id.lastIndexOf("."),
        parent = part.id.slice(0, dot);
      parts.push({
        id,
        type: key(part.type),
        parent: dot < 0 ? root : name(parent),
        pose: pose(part.at, dot < 0 ? zero : datum(parent), k),
      });
      for (const [i, list] of levels.entries()) if (part.last >= i) list.push(id);
      for (const paint of new Set(part.paints.map((v) => t.finish(v)))) {
        slots.push({
          id: slot(id, paint),
          part: id,
          substance: key(substance[paint]),
          appearance: finishID(paint),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: transmission(p) }
              : { kind: "opaque" },
        });
      }
      if (part.type === "Tyre") {
        colliders.push({
          id: name(part.id + ".treadBox"),
          part: id,
          response: "solid",
          pose: pose(zero, zero, k),
          shape: { kind: "box", size: scale([d.tyreWidth, 2 * d.radius, 2 * d.radius], k) },
        });
        // A one-micron test separates arithmetic noise from the minimum 50 mm
        // pusher lift. The load rating is a placement allowance, not a load solver.
        if (Math.abs(part.at[1] - d.radius) < 1e-6)
          supports.push({
            id: name(part.id + ".road"),
            part: id,
            contract: key("roadContact"),
            version: 1,
            pose: pose([0, -d.radius, 0], zero, k),
            tolerance: 0.001,
            mode: "requiresSupport",
            loadNewtons: 20000 * k * k,
            required: true,
          });
      }
    }
    // Collider dimensions and entry/seat poses come from the actual
    // fabricators. A whole-section proxy would seal the open entrances.
    for (const c of t.proxies) proxy(c.id, c.at, c.size);
    for (const a of t.ports) port(a.id, a.role, a.at, "socket");
    // Transform all four corners. Allow a deployed swing leaf, the
    // projecting mirrors and collector shoes reaching behind a short roof.
    const half = d.width / 2 + 1;
    const collector = d.last && p.roofGear === "collectors";
    for (const x of [-half, half])
      for (const z of [-d.length - (collector ? p.poleLength + 0.4 : 1.25), 1.25]) {
        const [a, , b] = scale(place(d, [x, 0, z]), k);
        left = Math.min(left, a);
        right = Math.max(right, a);
        back = Math.min(back, b);
        front = Math.max(front, b);
      }
    top = Math.max(
      top,
      k *
        (d.height +
          (collector ? 1.3 + p.poleLength * Math.sin((p.poleAngle * Math.PI) / 180) : 1.25)),
    );
  }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [left, 0, back], max: [right, top, front] },
    parts,
    slots,
    colliders,
    supports,
    attachments,
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("rigidBodywork") },
    lods: levels.map((list, level) => ({
      level,
      exactParts: list.map(local),
      ports: [...attachments, ...supports].map((p) => p.id),
      deviation: ([0, 0.28, 0.68][level] ?? 0) * (units[0]?.p.scale ?? 1),
      maxBytes: Math.min(16 * 1024 * 1024, 84 * triangleLimit(level)),
      maxTriangles: triangleLimit(level),
    })),
  };
}
/** @param level - Requested representation. @returns Bounded lease per assembly.
 * The writer additionally measures exact triangles and backing storage before allocation.
 * 84 bytes is the worst case of three unshared XYZ/normal corners and 32-bit indices. */
export const triangleLimit = (level: number) =>
  level === 0 ? 240000 : level === 1 ? 124000 : 62000;
