import {
  composePoses,
  rotateVector,
  type AssetConstruction,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { verifyMate } from "../naboo-hangar";
import { scoped } from "./assembly";
import type { TheedPalacePlan } from "./plan";

/** @param a - Actual vector. @param b - Expected vector. @returns Euclidean
 * distance. Compare forward axes, not quaternion signs at ±180 degrees. */
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** @param plan - Accepted placement. @param c - As-built, transformed SDK
 * frames. @returns One paired witness per aperture, none silently ignored. */
export function proveJoints(plan: TheedPalacePlan, c: AssetConstruction) {
  const parts = new Map(c.parts.map((p) => [p.id, p])),
    ports = new Map(c.attachments.map((a) => [a.id, a]));
  if (parts.size !== c.parts.length || ports.size !== c.attachments.length)
    throw RangeError("Palace identity collision");
  const resolved = new Map<LocalId, LocalPose>();
  const root = (id: LocalId, depth = 0): LocalPose => {
    const cached = resolved.get(id);
    if (cached) return cached;
    const p = parts.get(id);
    if (!p || depth > 48) throw RangeError("Broken palace hierarchy at " + id);
    const pose = p.parent ? composePoses(root(p.parent, depth + 1), p.pose) : p.pose;
    resolved.set(id, pose);
    return pose;
  };
  const read = (id: LocalId) => {
    const port = ports.get(id);
    if (!port || port.contract !== "levels:Passage" || port.version !== 1 || !port.required)
      throw RangeError("Missing built Levels port: " + id);
    return { ...port, pose: composePoses(root(port.part), port.pose) };
  };
  const others = new Map<string, LocalId>();
  for (const { run, from, to } of plan.runs) {
    const owner = "walk." + run.id;
    others.set(from, scoped(owner, "link." + run.id + ".port.0"));
    others.set(to, scoped(owner, "link." + run.id + ".port.1"));
  }
  for (const { key } of plan.terminals) others.set(key, scoped("cap." + key, "door.socket"));
  const joins = plan.ports.map(({ owner, port, key, socket, closed }) => {
    const mate = others.get(key);
    if (!mate) throw RangeError("Unsealed walk mouth: " + key);
    const a = read(scoped(owner, port)),
      b = read(mate);
    const tolerance = Math.min(a.tolerance, b.tolerance, 0.0001);
    const error = Math.max(
      distance(a.pose.position, socket.at),
      distance(b.pose.position, socket.at),
      distance(a.pose.position, b.pose.position),
    );
    const facing: Vec3 = [Math.cos(socket.yaw), 0, Math.sin(socket.yaw)];
    if (
      !(error <= tolerance) ||
      distance(rotateVector([1, 0, 0], a.pose.rotation), facing) > 1e-5 ||
      distance(rotateVector([-1, 0, 0], b.pose.rotation), facing) > 1e-5
    )
      throw RangeError("Misaligned built aperture: " + key);
    return { key, socket, closed, error, room: a, other: b };
  });
  const covered = new Set(joins.flatMap((j) => [j.room.id, j.other.id]));
  if (
    covered.size !== 2 * joins.length ||
    c.attachments.some((a) => a.contract === "levels:Passage" && !covered.has(a.id))
  )
    throw RangeError("Palace contains a duplicated or unmatched passage");
  // The flight aperture uses a vault section with a +Z normal, not Levels'
  // +X. Let its own owner check both its shape and mating orientation.
  const { flight, mounts } = plan.source.hangar;
  const shutter = mounts.find((m) => m.id === "shutter.hangar.aft");
  if (!shutter) throw RangeError("Unsealed flight aperture");
  verifyMate(flight, shutter);
  const placed = (id: string) => {
    const p = ports.get(scoped("hangar", id));
    if (!p) throw RangeError("Missing hangar joint: " + id);
    return { ...p, pose: composePoses(root(p.part), p.pose) };
  };
  const opening = placed(flight.id),
    cap = placed(shutter.id);
  verifyMate({ ...opening, section: flight.section }, { ...cap, section: shutter.section });
  return { joins, flight: { opening, cap } };
}
