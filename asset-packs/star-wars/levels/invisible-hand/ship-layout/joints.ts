import { composePoses, type AttachmentPort, type AssetBounds } from "@scenurgy/asset-sdk";
import type { Run } from "@scenurgy/levels-pack";
import type { LevelAssembly } from "../../shared/assembly";
import { framesFor, hasFloorContact } from "../contact";
import { verifyRouteJoin } from "../observation-route/placement";
import type { Door } from "./frames";

type Survey = ReturnType<LevelAssembly["finish"]>;
/** A proposed joint. An extension of a corridor acts as the next room
 * face. The source run still publishes its own independently scoped outlet. */
export interface Connection {
  readonly door: Door;
  readonly via: string;
  readonly run: Run;
  readonly end: 0 | 1;
}

/** @param built - The finished, unmasked SDK assembly. @param requested -
 * Native room and run pairings in the ship frame. @returns An indexed set
 * of measured connections. A bit of casing or a plate across an opening is
 * not a link. No search by nearest centre or by the order of crew doors. */
export function attestShipJoints(built: Survey, requested: readonly Connection[]) {
  const seek = framesFor(built.construction);
  const ports = new Map<string, AttachmentPort[]>();
  const floors = new Map<string, Float32Array>();
  const unused = new Set<string>();
  for (const o of built.occurrences) {
    ports.set(o.id, []);
    floors.set(o.id, built.contact.subarray(o.firstContact, o.firstContact + o.contactLength));
  }
  for (const p of built.construction.attachments) {
    if (p.contract !== "levels:Passage") continue;
    // Only top-level occurrence IDs are dot-free; nested packs keep all of
    // their local structure, including duplicated room and transfer names.
    const owner = ports.get(p.id.slice(0, p.id.indexOf(".")));
    if (!owner || unused.has(p.id) || !(p.tolerance > 0 && p.tolerance <= 1e-4))
      throw RangeError("Invalid ship passage identity or tolerance: " + p.id);
    owner.push({ ...p, pose: composePoses(seek(p.part), p.pose) });
    unused.add(p.id);
  }
  const joins = requested.map(({ door: { owner, socket }, via, run, end }) => {
    const name = owner + " / " + via;
    const [x, y, z] = socket.at;
    const room = ports.get(owner)?.filter((p) => {
      const [a, b, c] = p.pose.position;
      return Math.hypot(x - a, y - b, z - c) <= p.tolerance;
    });
    const candidates = ports.get(via);
    if (!candidates || room?.length !== 1 || !room[0])
      throw RangeError("Missing or ambiguous ship aperture: " + name);
    const joint = verifyRouteJoin(name, socket, run, end, room[0], { attachments: candidates });
    if (owner === via || !unused.delete(joint.roomPort.id) || !unused.delete(joint.corridorPort.id))
      throw RangeError("Repeated ship passage: " + name);
    // Test the physical floor separately on each side of the construction
    // seam, avoiding a hit on a coincident triangle at the exact boundary.
    // Three samples span a 0.72 m pedestrian track, not an AI navmesh.
    const c = Math.cos(socket.yaw),
      s = Math.sin(socket.yaw);
    for (const sign of [-1, 1]) {
      const floor = floors.get(sign < 0 ? owner : via);
      for (const lateral of [-0.36, 0, 0.36]) {
        const d = sign * 0.1;
        if (
          !floor ||
          !hasFloorContact(floor, [x + c * d - s * lateral, y, z + s * d + c * lateral])
        )
          throw RangeError(
            "Missing finished deck across " + name + " on " + (sign < 0 ? owner : via),
          );
      }
    }
    return { ...joint, owner, via, end };
  });
  if (unused.size) throw RangeError("Unconnected ship passage: " + Array.from(unused).join(", "));
  return joins;
}

/** @param bounds - Upright as-built projection of each module. @param joins -
 * Physical neighbours. Non-neighbours may never overlap. The tiny fitted
 * collars at connections can straddle a seam, but a neighbour cannot intrude
 * farther than the 0.40 m receiving recess along the crossing direction.
 * Here all junctions are cardinal; curves have orthogonal tangents at ends. */
export function assertClearance(
  bounds: ReadonlyMap<string, AssetBounds>,
  joins: ReturnType<typeof attestShipJoints>,
) {
  const boxes = [...bounds.entries()];
  for (const [i, [a, first]] of boxes.entries())
    for (const [b, second] of boxes.slice(i + 1)) {
      const depth = ([0, 1, 2] as const).map(
        (d) => Math.min(first.max[d], second.max[d]) - Math.max(first.min[d], second.min[d]),
      );
      // Single-precision coordinates up to 150 m justify 0.1 mm seam slack.
      if (depth.some((d) => d <= 1e-4)) continue;
      const joint = joins.find(
        (j) => (j.owner === a && j.via === b) || (j.owner === b && j.via === a),
      );
      const axis = joint && Math.abs(Math.cos(joint.socket.yaw)) > 0.5 ? 0 : 2;
      if (!joint || !((depth[axis] ?? Infinity) < 0.4))
        throw RangeError("Overlapping ship envelopes: " + a + " / " + b);
    }
}
