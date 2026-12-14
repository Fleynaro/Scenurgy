import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetConstruction,
  type AssetBounds,
  type LocalPose,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { mountMechanismControl, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import type { CorridorPlan, Detail } from "../corridors";
import { LevelAssembly, scopedLevelId } from "../../shared/assembly";
import { symbol } from "../halls/identity";

/** Same intact 64 MiB lease as Models, before removal of inspection faces.
 * Gallery models are not World saves. A consumer can instead request any
 * individual room from its public provider for close-up shots. */
export const templeBudget = {
  maxTriangles: 900000,
  maxDraws: 1600,
  maxRecords: 160000,
  maxBytes: 64 * 1024 ** 2,
};
const path = "/jedi-temple/assembly";
const axes = [0, 1, 2] as const;
const tolerance = 1e-4;
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The narrow common surface of the original room providers. The optional
 * survey is a presentation mask only; complete is always the physical view. */
interface NativeRoom {
  readonly sockets: readonly Socket[];
  readonly complete: readonly GalleryMesh[];
  readonly meshes: readonly GalleryMesh[];
  readonly contact: Float32Array;
  readonly construction: AssetConstruction;
  readonly mechanisms?: MechanismManifest;
}
/** Module origin, bounding volume in assembly metres, and transformed
 * thresholds. No vertex payload or fake proxy is retained a second time. */
export interface TempleModule {
  readonly id: string;
  readonly pose: LocalPose;
  readonly sockets: readonly Socket[];
  readonly bounds: AssetBounds;
  /** Native per-flight local stations for accessibility inspection. */
  readonly stair?: CorridorPlan;
}
export interface TempleDoor {
  readonly id: string;
  readonly socket: Socket;
}
export interface TempleJoin {
  readonly a: TempleDoor;
  readonly b: TempleDoor;
}
/** A lookup failure is not permission to pick the nearest other door. */
export function mouth(module: Pick<TempleModule, "id" | "sockets">, via: string): TempleDoor {
  const socket = module.sockets.find((s) => s.via === via);
  if (!socket) throw RangeError("Missing Temple entrance: " + module.id + "/" + via);
  return { id: module.id, socket };
}
/** Align completed thresholds, not volume centres. A Levels angle grows
 * from +X towards +Z; right-handed SDK yaw therefore has the opposite sign. */
export function matePose(source: Socket, target: Socket): LocalPose {
  const yaw = source.yaw - target.yaw - Math.PI;
  const rotation: LocalPose["rotation"] = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  const v = rotateVector(source.at, rotation),
    [x, y, z] = target.at;
  return { position: [x - v[0], y - v[1], z - v[2]], rotation };
}
/** Place the independently supplied frames before joining the graph. */
function transform(socket: Socket, pose: LocalPose): Socket {
  const [x, y, z, w] = pose.rotation;
  if (x || z || Math.abs(Math.hypot(y, w) - 1) > 1e-8)
    throw RangeError("Invalid upright placement");
  return { ...socket, at: applyPose(socket.at, pose), yaw: socket.yaw - 2 * Math.atan2(y, w) };
}
/** Rigid adapter only. Allow a tenth of a millimetre for Float32 seams. */
export function matchTempleDoors(a: Socket, b: Socket) {
  if (
    !(a.width > 0 && a.height > 0 && Number.isFinite(a.width + a.height)) ||
    a.profile !== b.profile ||
    a.width !== b.width ||
    a.height !== b.height ||
    !(distance(a.at, b.at) <= tolerance && Math.cos(a.yaw - b.yaw) < -1 + 1e-10)
  )
    throw RangeError("Mismatched Temple thresholds: " + a.via + " and " + b.via);
}
/** Resolve SDK attachment frames through their actual parentage. Checking
 * sockets alone would miss a bad parent offset or a lost namespaced port. */
function proveFrames(modules: readonly TempleModule[], c: AssetConstruction) {
  const parts = new Map(c.parts.map((p) => [p.id, p]));
  const used = new Set<LocalId>();
  const positions = new Map<string, { id: LocalId; pose: LocalPose }[]>();
  function owner(id: LocalId, depth = 0): LocalPose {
    const p = parts.get(id);
    if (!p || depth > 48) throw RangeError("Broken Temple ancestry: " + id);
    return p.parent ? composePoses(owner(p.parent, depth + 1), p.pose) : p.pose;
  }
  for (const p of c.attachments)
    if (p.contract === "levels:Passage") {
      if (!p.required || p.version !== 1 || !(p.tolerance > 0 && p.tolerance <= tolerance))
        throw RangeError("Incompatible Temple passage");
      const stem = p.id.split(".")[0] ?? "";
      const list = positions.get(stem) ?? [];
      list.push({ id: p.id, pose: composePoses(owner(p.part), p.pose) });
      positions.set(stem, list);
    }
  for (const m of modules)
    for (const s of m.sockets) {
      const match = positions
        .get(m.id)
        ?.filter((p) => distance(p.pose.position, s.at) <= tolerance);
      const port = match?.[0];
      if (
        !port ||
        match.length !== 1 ||
        used.has(port.id) ||
        distance(rotateVector([1, 0, 0], port.pose.rotation), [
          Math.cos(s.yaw),
          0,
          Math.sin(s.yaw),
        ]) > 1e-5
      )
        throw RangeError("Missing or displaced SDK passage: " + m.id + "/" + s.via);
      used.add(port.id);
    }
  if (used.size !== c.attachments.filter((p) => p.contract === "levels:Passage").length)
    throw RangeError("Unaccounted Temple attachment");
}
/** Min/max over both unmasked model and collision triangles, in installed
 * coordinates. This is intentionally stricter than checking box centres or
 * comparing the floor elevations of two multi-storey rooms. */
function occupied(contact: Float32Array, draws: readonly GalleryMesh[]): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const stream of [contact, ...draws.map((m) => m.positions)])
    for (let i = 0; i < stream.length; i += 3)
      for (const k of axes) {
        const v = stream[i + k] ?? NaN;
        min[k] = Math.min(min[k], v);
        max[k] = Math.max(max[k], v);
      }
  if (![...min, ...max].every(Number.isFinite)) throw RangeError("Invalid Temple bounds");
  return { min, max };
}
/** Authored routes use non-overlapping reservations. A shared frame plane
 * has zero thickness; any positive overlap beyond round-off is a refusal. */
type PieceBounds = { min: [number, number, number]; max: [number, number, number] };
type Measure = Pick<TempleModule, "id" | "bounds">;
type Intact = ReturnType<LevelAssembly["finish"]>;
/** A rectangular reservation contains empty air at the inside of a 90°
 * turn. At a nave it also includes the overhang of a distant window pier,
 * even outside that pier's bay. Refine broad hits with a conservative cover:
 * assign WHOLE triangles (both contact and unmasked optics) to 2 m plan
 * buckets by centroid, accumulating their *full* XYZ bounds. The bucket
 * only groups nearby faces; it never truncates a long slab to its cell.
 * Thus any positive volume shared by two face boxes still fails closed. */
function cover(room: Measure, full: Intact) {
  const occ = full.occurrences.find((o) => o.id === room.id);
  if (!occ) throw RangeError("No geometry to reserve: " + room.id);
  const groups = new Map<string, PieceBounds>();
  const streams: { positions: Float32Array; indices?: Uint16Array | Uint32Array }[] = [
    { positions: full.contact.subarray(occ.firstContact, occ.firstContact + occ.contactLength) },
    ...full.complete.slice(occ.firstDraw, occ.firstDraw + occ.draws),
  ];
  for (const { positions: p, indices: t } of streams) {
    for (let i = 0; i < (t?.length ?? p.length / 3); i += 3) {
      const u = (t?.[i] ?? i) * 3,
        v = (t?.[i + 1] ?? i + 1) * 3,
        w = (t?.[i + 2] ?? i + 2) * 3;
      const bin = (k: number) =>
        Math.floor(((p[u + k] ?? NaN) + (p[v + k] ?? NaN) + (p[w + k] ?? NaN)) / 6);
      const key = String(bin(0)) + ":" + String(bin(2));
      let box = groups.get(key);
      if (!box) {
        box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
        groups.set(key, box);
      }
      for (const k of axes) {
        const x = p[u + k] ?? NaN,
          y = p[v + k] ?? NaN,
          z = p[w + k] ?? NaN;
        box.min[k] = Math.min(box.min[k], x, y, z);
        box.max[k] = Math.max(box.max[k], x, y, z);
      }
    }
  }
  return [...groups.values()];
}
/** All bounds are computed from actual vertices. Zero thickness sheets
 * still block a volume when strictly INSIDE it, never at a shared seam. */
function intersects(a: AssetBounds, b: AssetBounds) {
  return axes.every((k) => a.min[k] < b.max[k] - tolerance && b.min[k] < a.max[k] - tolerance);
}
export function reserveTempleModules(modules: readonly Measure[], full?: Intact) {
  const cache = new Map<string, PieceBounds[]>();
  function shapes(m: Measure, model: Intact) {
    const existing = cache.get(m.id);
    if (existing) return existing;
    const cells = cover(m, model);
    cache.set(m.id, cells);
    return cells;
  }
  const conflicts: string[] = [];
  for (const [i, a] of modules.entries())
    for (const b of modules.slice(i + 1)) {
      if (!intersects(a.bounds, b.bounds)) continue;
      if (
        full &&
        !shapes(a, full).some(
          (x) => intersects(x, b.bounds) && shapes(b, full).some((y) => intersects(x, y)),
        )
      )
        continue;
      const spans = axes.map(
        (k) =>
          Math.min(a.bounds.max[k], b.bounds.max[k]) - Math.max(a.bounds.min[k], b.bounds.min[k]),
      );
      conflicts.push(
        "Overlapping Temple modules: " + a.id + " / " + b.id + " by " + spans.join(","),
      );
    }
  if (conflicts.length) throw RangeError(conflicts.join("; "));
}
/** Keep each module's own original cutaway mask. The world-space normal,
 * positions and normal vectors are shared between full and survey. */
type Mask = Pick<GalleryMesh, "surfaces" | "indices"> | boolean;
export class TempleFitter {
  private readonly stock = new LevelAssembly({
    path,
    label: "Jedi Temple",
    budget: templeBudget,
    fixedReason: symbol("static"),
    accuracy: "conservative",
  });
  private readonly staged: Omit<TempleModule, "bounds">[] = [];
  private readonly masks: Mask[] = [];
  private readonly used = new Set<Socket>();
  private readonly joins: TempleJoin[] = [];
  private readonly controls: MechanismControl[] = [];
  constructor(
    readonly lod: Detail,
    readonly cutaway: boolean,
  ) {}
  /** Install an occurrence, not a new copy of the provider definition. */
  install(id: string, room: NativeRoom, pose: LocalPose, stair?: CorridorPlan) {
    if (id.includes(".")) throw RangeError("Atomic Temple occurrence name required");
    this.stock.append(id, pose, { ...room, meshes: room.complete });
    if (this.cutaway) {
      const visible = new Map(room.meshes.map((m) => [m.positions, m]));
      for (const m of room.complete) {
        const preview = visible.get(m.positions);
        if (!preview || m === preview) {
          this.masks.push(!!preview);
          continue;
        }
        if (!preview.surfaces) throw RangeError("Unsourced survey geometry");
        this.masks.push({
          indices: preview.indices,
          surfaces: preview.surfaces.map((s) => ({
            ...s,
            part: scopedLevelId(id, s.part, path),
            slot: scopedLevelId(id, s.slot, path),
          })),
        });
      }
    }
    if (room.mechanisms)
      for (const control of room.mechanisms.controls)
        this.controls.push(
          mountMechanismControl(control, {
            pose,
            path: [id],
            part: (part) => scopedLevelId(id, part, path),
          }),
        );
    const module = {
      id,
      pose,
      sockets: room.sockets.map((s) => transform(s, pose)),
      ...(stair ? { stair } : {}),
    };
    this.staged.push(module);
    return (via: string) => mouth(module, via);
  }
  /** Bring a new provider to an open socket; leave its other mouths for
   * separately calculated branches. A single-use port can never fan out. */
  fit(id: string, room: NativeRoom, via: string, at: TempleDoor, stair?: CorridorPlan) {
    const pose = matePose(mouth({ id, sockets: room.sockets }, via).socket, at.socket);
    const door = this.install(id, room, pose, stair);
    this.join(at, door(via));
    return door;
  }
  join(a: TempleDoor, b: TempleDoor) {
    matchTempleDoors(a.socket, b.socket);
    if (a.id === b.id || this.used.has(a.socket) || this.used.has(b.socket))
      throw RangeError("Repeated Temple passage");
    this.used.add(a.socket);
    this.used.add(b.socket);
    this.joins.push({ a, b });
  }
  /** Do not return a partially fitted Temple, even when a bad join would
   * be hidden by a tower or by clipping the roof in the inspection view. */
  finish(entrance: TempleDoor) {
    if (!this.staged.some((m) => m.id === entrance.id && m.sockets.includes(entrance.socket)))
      throw RangeError("Uninstalled public entrance");
    const full = this.stock.finish(this.lod, false);
    const modules = this.staged.map((m, i) => {
      const occ = full.occurrences[i];
      if (!occ || occ.id !== m.id) throw RangeError("Untracked Temple occurrence");
      for (const socket of m.sockets)
        if (this.used.has(socket) === (socket === entrance.socket))
          throw RangeError("Unmatched or double-used entry " + m.id + "/" + socket.via);
      const bounds = occupied(
        full.contact.subarray(occ.firstContact, occ.firstContact + occ.contactLength),
        full.complete.slice(occ.firstDraw, occ.firstDraw + occ.draws),
      );
      return { ...m, bounds };
    });
    proveFrames(modules, full.construction);
    reserveTempleModules(modules, full);
    const meshes = this.cutaway
      ? full.complete.flatMap((draw, i) => {
          const mask = this.masks[i];
          return mask === true ? [draw] : mask ? [{ ...draw, ...mask }] : [];
        })
      : full.complete;
    const mechanisms = this.controls.length
      ? ({ schemaVersion: 1, controls: this.controls } as const)
      : undefined;
    if (mechanisms)
      validateMechanismManifest(
        mechanisms,
        new Set(meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part])),
      );
    return {
      ...full,
      meshes,
      modules,
      joins: this.joins,
      entrance,
      sockets: [entrance.socket],
      ...(mechanisms && { mechanisms }),
    };
  }
}
