import type { LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { LevelAssembly, type LevelOccurrence } from "../../shared/assembly";
import { key } from "../station/identity";
import { cut } from "../shared/casting";

/** Rigid occurrence frames turn from +Z towards +X. Levels socket yaw,
 * in contrast, starts at +X and turns towards +Z. Use that convention
 * consistently when pairing a turn with the side of a straight module. */
export function positioned(p: Vec3, pose: LocalPose): Vec3 {
  const [, v, , w] = pose.rotation,
    [x, y, z] = pose.position,
    a = 1 - 2 * v * v,
    b = 2 * v * w;
  return [x + a * p[0] + b * p[2], y + p[1], z - b * p[0] + a * p[2]];
}
type Tip = Socket & { room: string };
type Module = Omit<LevelOccurrence, "meshes"> & { complete: LevelOccurrence["meshes"] };
const precision = 0.0001;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Directed pairing uses real module outputs, not a predeclared number of
 * expected joins: moving a jamb or returning an inverted normal fails here.
 * Glazing, inspection collars and parking hooks are deliberately *not*
 * candidates for walking, even when physically on the same wall. */
export class Junctions {
  private readonly layout = new LevelAssembly({
    label: "Death Star",
    path: "/station",
    fixedReason: key("rigid"),
    accuracy: "conservative",
    budget: {
      maxTriangles: 800000,
      maxBytes: 64 * 1024 * 1024,
      maxRecords: 150000,
      maxDraws: 1000,
    },
    survey: (m) => cut(m)[0],
  });
  private readonly tips: Tip[] = [];
  private readonly links = new Map<string, Set<string>>();
  add(id: string, m: Module, sockets: readonly Socket[], position: Vec3, angle = 0) {
    const pose: LocalPose = {
      position,
      rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)],
    };
    this.layout.append(id, pose, { ...m, meshes: m.complete });
    if (sockets.length) this.links.set(id, new Set());
    for (const s of sockets)
      this.tips.push({ ...s, room: id, at: positioned(s.at, pose), yaw: s.yaw - angle });
    return pose;
  }
  finish(lod: 0 | 1 | 2, cutaway: boolean) {
    const open: Tip[] = [],
      seams: { a: Tip; b: Tip }[] = [];
    const used = new Set<Tip>();
    for (const a of this.tips) {
      if (used.has(a)) continue;
      const candidates = this.tips.filter((t) => a !== t && dist(t.at, a.at) < precision);
      const [b] = candidates;
      if (!b) {
        open.push(a);
        continue;
      }
      if (
        candidates.length !== 1 ||
        a.room === b.room ||
        used.has(b) ||
        a.width !== b.width ||
        a.height !== b.height ||
        a.profile !== b.profile ||
        Math.abs(Math.cos(a.yaw - b.yaw) + 1) > 1e-9
      )
        throw RangeError("Incompatible station threshold: " + a.room + "." + a.via);
      this.links.get(a.room)?.add(b.room);
      this.links.get(b.room)?.add(a.room);
      seams.push({ a, b });
      used.add(a);
      used.add(b);
    }
    const [entry] = open;
    if (!entry || open.length !== 1 || entry.room !== "arrival" || entry.via !== "front")
      throw RangeError(
        "Unmatched station thresholds " + open.map((s) => s.room + "." + s.via).join(", "),
      );
    const visited = new Set([entry.room]);
    for (const room of visited) for (const next of this.links.get(room) ?? []) visited.add(next);
    if (visited.size !== this.links.size) throw RangeError("Unreachable Death Star wing");
    return { ...this.layout.finish(lod, cutaway), seams, entry };
  }
}
export function agree(a: Vec3, b: Vec3, label: string) {
  if (dist(a, b) > precision) throw RangeError("Misaligned " + label);
}
