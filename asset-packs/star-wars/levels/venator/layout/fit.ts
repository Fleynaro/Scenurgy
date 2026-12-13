import {
  composePoses,
  type AssetBounds,
  type LocalPose,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { LevelAssembly, type LevelOccurrence } from "../../shared/assembly";
import { framesFor, hasFloorContact } from "../../invisible-hand/contact";
import { placeSocket } from "../../invisible-hand/ship-layout/frames";
import { parkedBounds, upright } from "../../invisible-hand/main-hangar-scene/placement";
import { key } from "../passages/identity";
import { buildVenatorPassage, type Detail, type PassageEdits } from "../passages";
import type { Side } from "../passages/stock";

/** The full-detail budget is independent of whether the user peels a roof.
 * Do not use the inspection projection to hide a too-expensive arrangement. */
export const venatorLayoutBudget = {
  maxTriangles: 900000,
  maxBytes: 64 * 1024 ** 2,
  maxDraws: 1500,
  maxRecords: 140000,
};
const tolerance = 0.0001;
interface Mouth {
  /** Occurrence key, independently namespaced by LevelAssembly. */
  readonly owner: string;
  /** Fully installed Levels datum, in ship metres. */
  readonly socket: Socket;
}
interface Join {
  /** Two installed, opposed openings at one physical seam. */
  readonly a: Mouth;
  readonly b: Mouth;
}
type Module = LevelOccurrence & { readonly complete?: readonly GalleryMesh[] };
type SocketBank = { readonly outlets: ReadonlyMap<Side, Socket> };
/** @returns The actual provider socket; an accidentally closed wall is an
 * invalid route, never permission to infer a doorway from the bounding box. */
export function opening(bay: SocketBank, id: Side) {
  const socket = bay.outlets.get(id);
  if (!socket) throw RangeError("No such deck opening: " + id);
  return socket;
}
/** Validate independently rebuilt attachment frames against the plan, not
 * against the values returned by the authoring function alone. The passages
 * in this ship are cardinal, so a thin AABB is conservative for each seam.
 * Every triangle entering the protected prism is refused, even where a
 * decorative sheet or collider would be missed by a centreline ray. */
export function verifyVenatorJoints(
  packet: ReturnType<LevelAssembly["finish"]>,
  joins: readonly Join[],
) {
  const { construction, occurrences, contact } = packet,
    resolve = framesFor(construction);
  const edges = construction.attachments.filter((a) => a.contract === "levels:Passage");
  const ports = new Map(edges.map((p) => [p.id as string, composePoses(resolve(p.part), p.pose)]));
  if (ports.size !== edges.length) throw RangeError("Ambiguous passage identities");
  const solids = new Map(
    occurrences.map((o) => [
      o.id,
      contact.subarray(o.firstContact, o.firstContact + o.contactLength),
    ]),
  );
  for (const { a, b } of joins) {
    const A = a.socket,
      B = b.socket;
    if (
      a.owner === b.owner ||
      A.profile !== B.profile ||
      Math.abs(A.width - B.width) > tolerance ||
      Math.abs(A.height - B.height) > tolerance ||
      Math.cos(A.yaw - B.yaw) > -1 + 1e-10 ||
      Math.hypot(A.at[0] - B.at[0], A.at[1] - B.at[1], A.at[2] - B.at[2]) > tolerance
    )
      throw RangeError("Broken pressure joint: " + a.owner + " / " + b.owner);
    for (const { owner, socket: s } of [a, b]) {
      const [x, y, z] = s.at,
        id = owner + "." + s.via,
        pose = ports.get(id),
        floor = solids.get(owner);
      if (!pose || !floor || !ports.delete(id))
        throw RangeError("Missing or repeated crew port: " + id);
      const [u, v, w, q] = pose.rotation;
      // +X is the conventional normal of the SDK passage. Test relative
      // direction rather than a particular quaternion sign at the half-turn.
      const dx = Math.cos(s.yaw),
        dz = Math.sin(s.yaw);
      if (
        Math.hypot(pose.position[0] - x, pose.position[1] - y, pose.position[2] - z) > tolerance ||
        Math.hypot(u, w, 1 - 2 * v * v - dx, -2 * q * v - dz) > 1e-5
      )
        throw RangeError("Unseated port: " + id);
      for (const r of [-0.42, 0, 0.42])
        if (!hasFloorContact(floor, [x - dx * 0.1 - r * dz, y, z - dz * 0.1 + r * dx]))
          throw RangeError("Missing deck at " + id);
      const rx = Math.abs(dx) > 0.5 ? 0.14 : 0.43,
        rz = Math.abs(dz) > 0.5 ? 0.14 : 0.43;
      for (let i = 0; i < floor.length; i += 9) {
        const excluded = (k: number, lo: number, hi: number) => {
          const p = floor[i + k] ?? NaN,
            t = floor[i + k + 3] ?? NaN,
            s = floor[i + k + 6] ?? NaN;
          return Math.max(p, t, s) < lo || Math.min(p, t, s) > hi;
        };
        if (
          !excluded(0, x - rx, x + rx) &&
          !excluded(2, z - rz, z + rz) &&
          !excluded(1, y + 0.025, y + 2.02)
        )
          throw RangeError("Crew route obstructed: " + id);
      }
    }
  }
  if (ports.size) throw RangeError("Unconnected crew passages: " + [...ports.keys()].join(", "));
  // A valid reserve of unmated modules must not be accepted as one deck.
  // A lift is one structural occurrence here; its landing transfer is reported
  // separately and is not a walk edge.
  const reached = new Set(["main"]);
  for (let count = 0; count < occurrences.length; count++) {
    const before = reached.size;
    for (const { a, b } of joins)
      if (reached.has(a.owner) || reached.has(b.owner)) {
        reached.add(a.owner);
        reached.add(b.owner);
      }
    if (reached.size === before) break;
  }
  if (occurrences.some((o) => !reached.has(o.id)))
    throw RangeError("Detached pressure compartment");
}
/** One-shot ship fitter. Every installation is rigid: even the transverse
 * approaches and the bend underneath the shaft use the same stock. */
export class RouteFitter {
  readonly joins: Join[] = [];
  private readonly bounds = new Map<string, AssetBounds>();
  private readonly writer = new LevelAssembly({
    label: "Venator interior",
    path: "/venator/layout",
    accuracy: "conservative",
    fixedReason: key("fixed"),
    budget: venatorLayoutBudget,
  });
  constructor(
    readonly lod: Detail,
    readonly lining: PassageEdits,
  ) {}
  /** Installation consumes the intact output regardless of any preview mask. */
  install(id: string, bay: Module, pose: LocalPose) {
    const bounds = parkedBounds(bay.construction.bounds, pose);
    for (const [other, b] of this.bounds)
      if (
        ([0, 1, 2] as const).every(
          (k) => Math.min(bounds.max[k], b.max[k]) - Math.max(bounds.min[k], b.min[k]) > tolerance,
        )
      )
        throw RangeError("Intersecting bays: " + other + " / " + id);
    this.bounds.set(id, bounds);
    this.writer.append(
      id,
      pose,
      { ...bay, meshes: bay.complete ?? bay.meshes },
      bay.construction.bounds,
    );
    return (socket: Socket): Mouth => ({ owner: id, socket: placeSocket(socket, pose) });
  }
  /** Fit one straight opening-to-opening link. A measured lateral offset
   * requires another junction; it is never absorbed by stretching the mouth. */
  async link(id: string, a: Mouth, b: Mouth, edits: PassageEdits = {}) {
    const [x, y, z] = a.socket.at,
      [u, v, w] = b.socket.at;
    const dx = Math.cos(a.socket.yaw),
      dz = Math.sin(a.socket.yaw);
    const length = (u - x) * dx + (w - z) * dz;
    if (
      Math.abs(y - v) > tolerance ||
      Math.abs((u - x) * dz - (w - z) * dx) > tolerance ||
      length < 3
    )
      throw RangeError("Misaligned crew stations: " + id);
    // The fitter works on the centimetre grid. Final port verification refuses
    // a fractional edit that would not actually reach the neighbouring datum.
    const bay = await buildVenatorPassage(this.lod, {
      ...this.lining,
      ...edits,
      length: Math.round(length * 100) / 100,
      doorWidth: a.socket.width,
      doorHeight: a.socket.height,
    });
    const fit = this.install(
      id,
      bay,
      upright([(x + u) / 2, y, (z + w) / 2], Math.PI / 2 - a.socket.yaw),
    );
    this.joins.push({ a, b: fit(opening(bay, "aft")) }, { a: fit(opening(bay, "fore")), b });
  }
  /** @returns Intact meshes with checked collision evidence and all closed
   * pedestrian obligations accounted for. Flight interfaces are not walk edges. */
  finish() {
    const packet = this.writer.finish(this.lod, false);
    verifyVenatorJoints(packet, this.joins);
    return { ...packet, joins: this.joins };
  }
}
