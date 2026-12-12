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
import type { Part, Truck, V } from "./mesh";
import { key } from "./parameters";
import { finishID, substance, transmission } from "./materials";
import { jointY } from "./joints";

/** @param path - Assembly-specific hierarchical name. @returns Validated address. */
const local = (path: string) => parseLocalId(path, "/trucks/parts");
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
/** Resolve the same authoritative optical policy for the SDK and for an
 * already assembled Site survey. Part/finish IDs remain opaque outside the
 * producer; a mirror has a glass substrate but is not a windscreen.
 * @param t - Owning assembly. @param part - Authored part, before drawing.
 * @returns The exact original slot inventory in first-paint order. */
export function* truckSlots(t: Truck, part: Part): Iterable<SurfaceSlot> {
  const id = local(t.d.id + "." + part.id);
  for (const paint of new Set(part.paints.map((v) => t.finish(v)))) {
    yield {
      id: slot(id, paint),
      part: id,
      substance: key(substance[paint]),
      appearance: finishID(paint),
      optical:
        paint === "glass"
          ? { kind: "transmissive", transmittance: transmission(t.p) }
          : { kind: "opaque" },
    };
  }
}
/** @param units - Fully resolved fabrication plans, with no vertex buffers.
 * @returns Stable part frames, surface bindings, ports and kinematic proxy.
 * Only roots carry yaw. The primary root is at the road origin, so absolute
 * trailer yaw and translation are already relative to that common parent. */
export function construction(units: readonly Truck[]): AssetConstruction {
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [],
    colliders: ColliderRecipe[] = [],
    supports: SupportPort[] = [],
    attachments: AttachmentPort[] = [];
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
      type: key(d.index ? "Trailer" : "Truck"),
      pose: pose(d.origin, zero, k, d.yaw),
      ...(d.index ? { parent: local("truck") } : {}),
    });
    const datums = new Map(t.parts.map((part) => [part.id, part.at]));
    /** @param id - Unit-local part. @returns Datum, or fail before publishing an orphan. */
    function datum(id: string) {
      const v = datums.get(id);
      if (!v) throw Error("Missing truck part " + id);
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
      for (const surface of truckSlots(t, part)) slots.push(surface);
      if (part.type === "Tyre") {
        colliders.push({
          id: name(part.id + ".sphere"),
          part: id,
          response: "solid",
          pose: pose(zero, zero, k),
          shape: { kind: "sphere", radius: k * d.radius },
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
    proxy("chassis", [0, d.deck - 0.11, -d.length / 2], [d.width * 0.46, 0.22, d.length]);
    if (!d.index) {
      proxy(
        "cab",
        [0, d.deck + d.cabHeight / 2, -d.cabLength / 2],
        [d.cabWidth, d.cabHeight, d.cabLength],
      );
      const at: V = [0, d.deck, -d.cabLength / 2];
      port("cab", "cabMount", at, "base");
      port("chassis", "cabMount", at, "frontMount");
    }
    const tilt =
      ((d.bodyKind === "dump" ? p.dumpTilt : d.bodyKind === "tow" ? p.towTilt : 0) * Math.PI) / 180;
    const reach = (d.bodyHeight + 0.25) * Math.sin(tilt);
    const rise = d.bodyKind === "crane" ? (p.boomAngle * Math.PI) / 180 : tilt;
    const height = d.bodyHeight + d.bodyLength * Math.sin(rise);
    if (d.bodyKind !== "none") {
      const centre = d.bodyFront - d.bodyLength / 2,
        at: V = [0, d.deck, centre];
      port("body", "bodyMount", at, "base");
      port("chassis", "bodyMount", at, "rearMount");
      proxy(
        "body",
        [0, d.deck + height / 2, centre - reach / 2],
        [d.bodyWidth, height, d.bodyLength + reach],
      );
    }
    const next = units[d.index + 1],
      prev = units[d.index - 1];
    if (next)
      port(
        "chassis",
        next.d.coupling === "semi" ? "fifthWheel" : "towEye",
        [0, jointY(t, next), d.socket],
        "socket",
      );
    if (prev)
      port(
        "chassis",
        d.coupling === "semi" ? "fifthWheel" : "towEye",
        [0, jointY(prev, t), d.pin],
        "pin",
      );
    // Rotate all four stock corners. These independent margins enclose
    // mirrors, feet, chains, outriggers and the tips of raised equipment.
    const half = Math.max(d.width, d.cabWidth, d.bodyWidth) / 2 + 0.8;
    for (const x of [-half, half])
      for (const z of [-d.length - reach - 0.65, Math.max(0.75, d.pin + 0.2)]) {
        const [a, , b] = scale(place(d, [x, 0, z]), k);
        left = Math.min(left, a);
        right = Math.max(right, a);
        back = Math.min(back, b);
        front = Math.max(front, b);
      }
    top = Math.max(top, k * (d.deck + Math.max(d.cabHeight + 1.1, height + 1.25)));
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
/** @param level - Requested representation. @returns Bounded lease per train.
 * The writer additionally measures exact triangles and backing storage before allocation.
 * 84 bytes is the worst case of three unshared XYZ/normal corners and 32-bit indices. */
export const triangleLimit = (level: number) =>
  level === 0 ? 240000 : level === 1 ? 108000 : 48000;
