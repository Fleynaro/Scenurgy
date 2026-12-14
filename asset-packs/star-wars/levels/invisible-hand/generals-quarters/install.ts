import {
  composePoses,
  type AssetConstruction,
  type AttachmentPort,
  type LocalPose,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { placeHandProp, type HandProp, type HandControls } from "../../../props/invisible-hand";
import { placeWalkInConsole } from "../../../props/invisible-hand/walk-in-console";
import type { Vec3 } from "@scenurgy/contracts";
import { local } from "./identity";
import type { QuartersPlan } from "./plan";
import type { Shell } from "./stock";
import { origin } from "./stock";
import { appendStrut } from "./strut";

type Hosts = QuartersPlan["deck"]["mounts"];
type Fitting = Exclude<keyof Hosts, "leftPost" | "rightPost">;
/** Optional parameter patches belong to an occurrence, not the provider.
 * An edit of one upholstered seat cannot silently change its neighbour. */
export type FittingEdits = Partial<Record<Fitting, HandControls | false>>;
/** @param k - Shared room. @param asset - Provider in assembly coordinates.
 * The room owns one digest of all structural triangles. Retain child owners,
 * slots and joints, not competing copies of each subassembly's mesh proxy. */
export function inherit(k: Shell, asset: AssetConstruction) {
  for (const p of asset.parts)
    k.parts.push(p.parent === undefined ? { ...p, parent: local("quarters") } : p);
  k.slots.push(...asset.slots);
  k.attachments.push(...asset.attachments);
  k.supports.push(...asset.supports);
}
/** @param host - Room-space support. @param anchor - Local object socket.
 * @param frame - Actual object placement in room space. A quaternion and
 * its negation are the same transformation. Reject misseated assemblies. */
export function verifyQuartersMount(
  host: AttachmentPort,
  anchor: AttachmentPort,
  frame: LocalPose,
) {
  const at = composePoses(frame, anchor.pose),
    b = host.pose;
  const err = Math.hypot(...at.position.map((a, i) => a - (b.position[i] ?? NaN)));
  const dot = at.rotation.reduce((d, x, i) => d + x * (b.rotation[i] ?? NaN), 0);
  if (
    host.contract !== anchor.contract ||
    host.version !== anchor.version ||
    !(err <= Math.min(host.tolerance, anchor.tolerance) && Math.abs(dot) > 1 - 1e-8)
  )
    throw RangeError("Mismatched deck fitting: " + host.id);
}
/** @param floor - Deck contacts only, not the appliance sitting on top.
 * @param point - Room-space bearing. For a real support the XZ projection
 * must be in an actual horizontal floor triangle at the requested height.
 * A table leg above a deeper well cannot pass by sharing the host ID. */
function seated(floor: Float32Array, point: Vec3) {
  const [x, y, z] = point;
  for (let i = 0; i < floor.length; i += 9) {
    if (
      Math.abs((floor[i + 1] ?? NaN) - y) > 0.0001 ||
      Math.abs((floor[i + 4] ?? NaN) - y) > 0.0001 ||
      Math.abs((floor[i + 7] ?? NaN) - y) > 0.0001
    )
      continue;
    const X = floor[i] ?? NaN,
      Z = floor[i + 2] ?? NaN;
    const bx = (floor[i + 3] ?? NaN) - X,
      bz = (floor[i + 5] ?? NaN) - Z,
      cx = (floor[i + 6] ?? NaN) - X,
      cz = (floor[i + 8] ?? NaN) - Z;
    const area = bx * cz - bz * cx;
    if (Math.abs(area) < 1e-10) continue;
    const u = ((x - X) * cz - (z - Z) * cx) / area,
      v = (bx * (z - Z) - bz * (x - X)) / area;
    if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) return true;
  }
  return false;
}
/** @param k - Native writer. @param plan - Deck-authored bearings.
 * @param meshes - Installed visuals. @param solids - Assembly-space contacts.
 * @param floor - Verified reservoir of support faces, in room metres.
 * @param edits - Independent prop details, optional. @returns The actual
 * paired sockets: unfitted hosts remain available as declared by the deck. */
export function install(
  k: Shell,
  plan: QuartersPlan,
  meshes: GalleryMesh[],
  solids: Float32Array[],
  floor: Float32Array,
  edits: FittingEdits,
) {
  const {
    c,
    deck: { mounts },
  } = plan;
  const joints: { host: AttachmentPort; anchor: AttachmentPort; pose: LocalPose }[] = [];
  const join = (host: AttachmentPort, anchor: AttachmentPort, pose: LocalPose) => {
    verifyQuartersMount(host, anchor, pose);
    joints.push({ host, anchor, pose });
  };
  k.layer = "quarters.structural";
  if (c.struts)
    for (const name of ["leftPost", "rightPost"] as const) {
      const { at, port } = mounts[name],
        id = "post." + name;
      if (!seated(floor, at)) throw RangeError("Missing strut shoe: " + id);
      const { mount, head, pose } = appendStrut(k, id, at, c.height);
      join(port, mount, pose);
      // The ceiling is parented at its centre at Y=height; its receptors are
      // local to that datum, not translated up by a second room height.
      const mate = {
        ...head,
        id: local(id + ".socket"),
        part: local("quarters.ceiling"),
        pose: { ...origin, position: [at[0], 0, at[2]] as const },
      };
      k.attachments.push(mate);
      join(
        { ...mate, pose: composePoses({ ...origin, position: [0, c.height, 0] }, mate.pose) },
        head,
        pose,
      );
    }
  const items: [Fitting, HandProp | "walk-in-console", boolean][] = [
    ["table", "tactical-table", c.table],
    ["chair", "observation-seat", c.chair],
    ["leftLight", "beacon-stand", c.beacons],
    ["rightLight", "beacon-stand", c.beacons],
    ["leftConsole", "walk-in-console", c.wingConsoles],
    ["rightConsole", "walk-in-console", c.wingConsoles],
  ];
  for (const [name, kind, enabled] of items) {
    const patch = edits[name];
    if (!enabled || patch === false) continue;
    const { at, yaw, port } = mounts[name],
      id = "object." + name;
    const placement = { id, at, yaw };
    const { construction, contact, mount, deckPose } =
      kind === "walk-in-console"
        ? placeWalkInConsole(meshes, k.lod, placement, patch)
        : placeHandProp(meshes, k.lod, kind, placement, patch);
    join(port, mount, deckPose);
    solids.push(contact);
    const qualify = (n: string) => local(id + "." + n),
      frames = new Map<string, LocalPose>();
    for (const p of construction.parts) {
      const base = p.parent === undefined ? deckPose : frames.get(p.parent);
      if (!base) throw RangeError("Unbound accessory parent");
      const pose = composePoses(base, p.pose);
      frames.set(p.id, pose);
      k.parts.push({
        ...p,
        id: qualify(p.id),
        parent: p.parent === undefined ? local("quarters") : qualify(p.parent),
        pose: p.parent === undefined ? pose : p.pose,
      });
    }
    for (const s of construction.slots)
      k.slots.push({ ...s, id: qualify(s.id), part: qualify(s.part) });
    k.attachments.push(mount);
    for (const foot of construction.supports) {
      const frame = frames.get(foot.part);
      if (!frame) throw RangeError("Unbound accessory support");
      const pose = composePoses(frame, foot.pose);
      if (
        foot.mode !== "requiresSupport" ||
        foot.contract !== port.contract ||
        Math.abs(pose.position[1] - at[1]) > 0.001 ||
        !seated(floor, pose.position)
      )
        throw RangeError("Unseated accessory support: " + id);
      k.supports.push({ ...foot, id: qualify(foot.id), part: qualify(foot.part) });
      k.supports.push({
        ...foot,
        id: qualify(foot.id + ".bearing"),
        part: port.part,
        pose,
        mode: "supports",
      });
    }
  }
  return { joints, installed: items.filter(([name, , on]) => on && edits[name] !== false).length };
}
