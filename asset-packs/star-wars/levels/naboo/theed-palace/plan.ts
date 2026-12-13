import { applyPose, composePoses, rotateVector, type LocalPose } from "@scenurgy/asset-sdk";
import {
  matchPassageEndpoint,
  point,
  slices,
  conflict,
  type Run,
  type Slice,
  type Socket,
} from "@scenurgy/levels-pack";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import {
  admitPalace,
  connections,
  galleryFinish,
  type PalaceControls,
  type PalaceLink,
} from "./controls";
import { palaceRooms, type PalaceMouth, type RoomShell } from "./components";

/** Radians measured towards +Z translate to a negative quaternion angle
 * around the positive Y axis in the shared right-handed SDK frame. */
const spin = (angle: number): LocalPose["rotation"] => [
  0,
  Math.sin(-angle / 2),
  0,
  Math.cos(-angle / 2),
];
const degree = Math.PI / 180;
type Endpoint = { readonly room: RoomShell; readonly key: string; readonly mouth: PalaceMouth };
type Placement = {
  readonly room: RoomShell;
  readonly bearing: number;
  readonly pose: LocalPose;
  readonly slab: Slice;
};
type Edge = { readonly a: Endpoint; readonly b: Endpoint; readonly intent: PalaceLink };
type Applied = { readonly run: Run; readonly from: string; readonly to: string };
type Branch = {
  readonly placed: ReadonlyMap<string, Placement>;
  readonly runs: readonly Applied[];
  readonly volumes: readonly Slice[];
};

/** @param room - Room envelope. @param bearing - Rotation in XZ radians.
 * @param position - Absolute origin. @returns A floor extrusion of all four
 * transformed corners, not an enlarged axis-aligned world rectangle. */
function place(room: RoomShell, bearing: number, position: Vec3): Placement {
  const pose = { position, rotation: spin(bearing) },
    { min, max } = room.bounds;
  const corner = (x: number, z: number): Vec2 => {
    const v = applyPose([x, 0, z], pose);
    return [v[0], v[2]];
  };
  return {
    room,
    bearing,
    pose,
    slab: {
      min: position[1] + min[1],
      max: position[1] + max[1],
      poly: [
        corner(min[0], min[2]),
        corner(max[0], min[2]),
        corner(max[0], max[2]),
        corner(min[0], max[2]),
      ],
    },
  };
}
/** @param p - Rigid placement. @param e - Local aperture. @returns A native
 * Levels endpoint after independently checking the sibling's SDK frame. */
function expose(p: Placement, e: Endpoint): Socket {
  const { socket, port } = e.mouth;
  const at = applyPose(socket.at, p.pose),
    yaw = socket.yaw + p.bearing;
  const placed = composePoses(p.pose, port.pose),
    n = rotateVector([1, 0, 0], placed.rotation);
  if (
    port.contract !== "levels:Passage" ||
    port.version !== 1 ||
    !port.required ||
    Math.hypot(n[0] - Math.cos(yaw), n[1], n[2] - Math.sin(yaw)) > 1e-6 ||
    Math.hypot(...placed.position.map((x, i) => x - (at[i] ?? Infinity))) > 0.0001
  )
    throw RangeError("Room port disagrees with the finished aperture: " + e.key);
  return { ...socket, at, yaw };
}
/** @param e - Moved interface. @param facing - Required outward direction.
 * @param at - Required sill centre. @returns The *only* rigid room transform
 * satisfying this pair of floor and heading constraints. An offset hangar
 * opening therefore translates its parent, rather than shifting the corridor. */
function attach(e: Endpoint, facing: number, at: Vec3) {
  const bearing = facing - e.mouth.socket.yaw;
  const v = rotateVector(e.mouth.socket.at, spin(bearing));
  return place(e.room, bearing, [at[0] - v[0], at[1] - v[1], at[2] - v[2]]);
}
/** @param state - Earlier trial. @param edge - Addressed obligation.
 * @param scale - Signed bend in radians as authored. @param length - Metres
 * along the plan arc. @param finish - Native Levels channel table.
 * @returns Accepted snapshot or undefined for a reversible spatial conflict. */
function attempt(
  state: Branch,
  edge: Edge,
  scale: number,
  length: number,
  finish: Run["finish"],
): Branch | undefined {
  const forward = state.placed.has(edge.a.room.id),
    a = forward ? edge.a : edge.b,
    b = forward ? edge.b : edge.a;
  const anchor = state.placed.get(a.room.id);
  if (!anchor) throw RangeError("Missing traversal anchor");
  const fixed = expose(anchor, a),
    turn = forward ? scale : -scale;
  // Keep the inner edge away from the arc centre even on the narrower of
  // two dissimilar apertures. The native straight limit uses sinc internally.
  if (length < (Math.max(fixed.width, b.mouth.socket.width) / 2 + 0.9) * Math.abs(turn)) return;
  const end = point(fixed.at, fixed.yaw, turn, length, 0, 1);
  const previous = state.placed.get(b.room.id),
    facing = fixed.yaw + turn + Math.PI;
  const candidate = previous ?? attach(b, facing, end),
    fitted = expose(candidate, b);
  if (
    Math.hypot(...end.map((v, i) => v - (fitted.at[i] ?? Infinity))) > 1e-6 ||
    Math.cos(fitted.yaw - facing) < 1 - 1e-12
  )
    return;
  if (!previous) {
    for (const other of state.placed.values()) if (conflict(candidate.slab, other.slab)) return;
    if (state.volumes.some((s) => conflict(s, candidate.slab))) return;
  }
  const run: Run = {
    id: edge.intent.id,
    from: edge.a.room.id,
    to: edge.b.room.id,
    a: { ...(forward ? fixed : fitted), via: edge.intent.id },
    b: { ...(forward ? fitted : fixed), via: edge.intent.id },
    turn: scale,
    length,
    steps: 0,
    door: "none",
    open: true,
    finish,
  };
  if (
    matchPassageEndpoint(fixed, run) !== (forward ? 0 : 1) ||
    matchPassageEndpoint(fitted, run) !== (forward ? 1 : 0)
  )
    throw RangeError("Inverted corridor witness");
  const placed = new Map(state.placed).set(b.room.id, candidate),
    pieces = slices(run);
  for (const span of pieces) {
    if (state.volumes.some((s) => conflict(s, span))) return;
    // Rooms deliberately reserve part of their adjoining sleeve for trim.
    // Every sweep is horizontal and under 180°, so the entire cut stays on
    // the outward side of its own two planes (R - halfWidth remains positive).
    for (const other of placed.values())
      if (other !== candidate && other !== anchor && conflict(other.slab, span)) return;
  }
  return {
    placed,
    runs: [...state.runs, { run, from: edge.a.key, to: edge.b.key }],
    volumes: [...state.volumes, ...pieces],
  };
}
/** @param overrides - Sparse scalar channels, possibly including routes.
 * @param graph - Optional typed replacement for the JSON editor graph.
 * @returns A connected, ordered, collision-checked placement of every room.
 * The core well and the hangar's full volume participate in all searches.
 * Exhaustion is an explicit budget refusal, not a proof of impossibility. */
export function planTheedPalace(
  overrides: Partial<PalaceControls> = {},
  graph?: readonly PalaceLink[],
) {
  const c = admitPalace({ ...overrides, ...(graph ? { routes: JSON.stringify(graph) } : {}) });
  const source = palaceRooms(c),
    finish = galleryFinish(c);
  const ends = new Map<string, Endpoint>(),
    used = new Set<string>();
  for (const room of source.rooms)
    for (const mouth of room.mouths) {
      const key = room.id + "." + mouth.socket.via;
      if (ends.has(key)) throw RangeError("Duplicate room port");
      ends.set(key, { room, mouth, key });
    }
  const take = (key: string) => {
    const end = ends.get(key);
    if (!end || used.has(key)) throw RangeError("Unknown or already occupied palace mouth: " + key);
    used.add(key);
    return end;
  };
  const edges: Edge[] = connections(c).map((intent) => {
    const a = take(intent.from),
      b = take(intent.to);
    if (a.room === b.room) throw RangeError("No self-passage through a room");
    return { a, b, intent };
  });
  const first = source.rooms.find((room) => room.id === "foyer");
  if (!first) throw RangeError("No palace origin");
  const origin = place(first, c.heading * degree, [0, 0, 0]);
  let trials = 0;
  function search(state: Branch, pending: readonly Edge[]): Branch | undefined {
    if (!pending.length) return state.placed.size === source.rooms.length ? state : undefined;
    const edge = pending.find(
      (e) => state.placed.has(e.a.room.id) || state.placed.has(e.b.room.id),
    );
    if (!edge) return;
    const { run, turn } = edge.intent;
    // Address order is lexical. Missing channels explore low-cost straight
    // options first. Supplied numeric zero is NOT treated as missing.
    for (const heading of turn === undefined ? [0, 90, -90, 45, -45] : [turn])
      for (const span of run === undefined ? [28, 42, 55] : [run]) {
        if (++trials > 512) throw RangeError("Palace fit budget exhausted");
        const candidate = attempt(
          state,
          edge,
          heading * degree * (c.mirror ? -1 : 1),
          span * c.runScale,
          finish,
        );
        if (!candidate) continue;
        const result = search(
          candidate,
          pending.filter((e) => e !== edge),
        );
        if (result) return result;
      }
    return undefined;
  }
  const solution = search({ placed: new Map([[first.id, origin]]), runs: [], volumes: [] }, edges);
  if (!solution) throw RangeError("Unconnected or overlapping palace graph");
  const ports = Array.from(ends.values(), (e) => {
    const p = solution.placed.get(e.room.id);
    if (!p) throw RangeError("Unplaced room " + e.room.id);
    return {
      key: e.key,
      owner: e.room.id,
      socket: expose(p, e),
      port: e.mouth.port.id,
      closed: !used.has(e.key),
    };
  });
  return {
    c,
    source,
    placements: [...solution.placed.values()],
    runs: solution.runs,
    ports,
    terminals: ports.filter((p) => p.closed),
    trials,
  };
}
export type TheedPalacePlan = ReturnType<typeof planTheedPalace>;
